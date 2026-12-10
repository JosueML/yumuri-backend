import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { UsuarioPublico } from '../auth/auth.service';
import { User } from '../auth/entities/user.entity';
import { hashPassword } from '../auth/password';
import { CreateUsuarioDto } from './dto/create-usuario.dto';
import { UpdateUsuarioDto } from './dto/update-usuario.dto';

@Injectable()
export class UsuariosService {
  constructor(
    @InjectRepository(User)
    private readonly userRepository: Repository<User>,
  ) {}

  findAll(): Promise<User[]> {
    return this.userRepository.find({ order: { id: 'ASC' } });
  }

  async findOne(id: number): Promise<User> {
    const user = await this.userRepository.findOne({ where: { id } });
    if (!user) {
      throw new NotFoundException(`No se encontró el usuario con id ${id}`);
    }
    return user;
  }

  async create(dto: CreateUsuarioDto): Promise<UsuarioPublico> {
    const email = this.normalizarEmail(dto.email);
    await this.asegurarEmailLibre(email);

    const user = await this.userRepository.save(
      this.userRepository.create({
        email,
        passwordHash: await hashPassword(dto.password),
        nombre: dto.nombre?.trim(),
        rol: dto.rol,
      }),
    );

    return this.findOne(user.id);
  }

  async update(id: number, dto: UpdateUsuarioDto): Promise<UsuarioPublico> {
    const actual = await this.findOne(id);
    const cambios: Partial<User> = {};

    if (dto.email !== undefined) {
      const email = this.normalizarEmail(dto.email);
      if (email !== actual.email) {
        await this.asegurarEmailLibre(email);
        cambios.email = email;
      }
    }

    if (dto.nombre !== undefined) {
      cambios.nombre = dto.nombre.trim();
    }

    if (dto.rol !== undefined && dto.rol !== actual.rol) {
      if (actual.rol === 'admin') {
        await this.asegurarQueda1Admin(
          'No se puede quitar el rol de admin al último administrador',
        );
      }
      cambios.rol = dto.rol;
    }

    if (dto.password !== undefined) {
      cambios.passwordHash = await hashPassword(dto.password);
    }

    if (Object.keys(cambios).length > 0) {
      // save (no update) para que el cambio quede en el historial.
      await this.userRepository.save({ id, ...cambios });
    }

    return this.findOne(id);
  }

  async remove(id: number, actorId: number): Promise<{ deleted: boolean }> {
    if (id === actorId) {
      throw new BadRequestException('No puedes eliminar tu propio usuario');
    }

    const user = await this.findOne(id);
    if (user.rol === 'admin') {
      await this.asegurarQueda1Admin(
        'No se puede eliminar al último administrador',
      );
    }

    // Borrado lógico: el usuario y su historial se conservan, pero ya no puede entrar.
    await this.userRepository.softRemove({ id } as User);
    return { deleted: true };
  }

  private normalizarEmail(email: string): string {
    return email.trim().toLowerCase();
  }

  private async asegurarEmailLibre(email: string): Promise<void> {
    const existente = await this.userRepository.findOne({
      where: { email },
      withDeleted: true,
    });
    if (existente?.fechaEliminacion) {
      throw new ConflictException(
        `El email ${email} pertenece a un usuario eliminado (id ${existente.id}); se conserva por trazabilidad`,
      );
    }
    if (existente) {
      throw new ConflictException(`Ya existe un usuario con el email ${email}`);
    }
  }

  /** Lanza un error si el usuario afectado es el único admin que queda. */
  private async asegurarQueda1Admin(mensaje: string): Promise<void> {
    const admins = await this.userRepository.count({ where: { rol: 'admin' } });
    if (admins <= 1) {
      throw new BadRequestException(mensaje);
    }
  }
}
