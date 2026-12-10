import {
  BadRequestException,
  Injectable,
  Logger,
  OnApplicationBootstrap,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { ChangePasswordDto } from './dto/change-password.dto';
import { LoginDto } from './dto/login.dto';
import { User } from './entities/user.entity';
import {
  hashPassword,
  isLegacyHash,
  PASSWORD_MIN,
  verifyPassword,
} from './password';

export type UsuarioPublico = Omit<User, 'passwordHash'>;

@Injectable()
export class AuthService implements OnApplicationBootstrap {
  private readonly logger = new Logger(AuthService.name);

  constructor(
    @InjectRepository(User)
    private readonly userRepository: Repository<User>,
    private readonly jwtService: JwtService,
    private readonly configService: ConfigService,
  ) {}

  async onApplicationBootstrap(): Promise<void> {
    await this.seedAdmin();
  }

  /**
   * Crea el primer usuario administrador a partir de ADMIN_EMAIL y
   * ADMIN_PASSWORD cuando la tabla de usuarios está vacía. Si ya existe
   * algún usuario no hace nada, así que es seguro en cada arranque.
   */
  async seedAdmin(): Promise<void> {
    const totalUsuarios = await this.userRepository.count();
    if (totalUsuarios > 0) return;

    const email = this.configService.get<string>('ADMIN_EMAIL')?.trim();
    const password = this.configService.get<string>('ADMIN_PASSWORD');

    if (!email || !password) {
      this.logger.warn(
        'No hay usuarios y faltan ADMIN_EMAIL/ADMIN_PASSWORD en el .env: nadie podrá iniciar sesión.',
      );
      return;
    }

    if (password.length < PASSWORD_MIN) {
      throw new Error(
        `ADMIN_PASSWORD debe tener al menos ${PASSWORD_MIN} caracteres`,
      );
    }

    const admin = this.userRepository.create({
      email: email.toLowerCase(),
      passwordHash: await hashPassword(password),
      nombre: this.configService.get<string>('ADMIN_NOMBRE') ?? 'Administrador',
      rol: 'admin',
    });
    await this.userRepository.save(admin);
    this.logger.log(`Usuario administrador inicial creado: ${admin.email}`);
  }

  /** Busca un usuario incluyendo su passwordHash (que por defecto no se carga). */
  private findWithPassword(where: Partial<Pick<User, 'id' | 'email'>>) {
    return this.userRepository.findOne({
      where,
      select: {
        id: true,
        email: true,
        passwordHash: true,
        nombre: true,
        rol: true,
        fechaCreacion: true,
        fechaModificacion: true,
      },
    });
  }

  private sinPassword(user: User): UsuarioPublico {
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    const { passwordHash, ...publico } = user;
    return publico;
  }

  async validateUser(
    email: string,
    password: string,
  ): Promise<UsuarioPublico | null> {
    const user = await this.findWithPassword({
      email: email.trim().toLowerCase(),
    });
    if (!user) return null;

    const isValid = await verifyPassword(password, user.passwordHash);
    if (!isValid) return null;

    // Migrar hashes antiguos a bcrypt aprovechando que tenemos la contraseña.
    if (isLegacyHash(user.passwordHash)) {
      await this.userRepository.save({
        id: user.id,
        passwordHash: await hashPassword(password),
      });
    }

    return this.sinPassword(user);
  }

  async findById(id: number): Promise<User | null> {
    return this.userRepository.findOne({ where: { id } });
  }

  async changePassword(userId: number, dto: ChangePasswordDto): Promise<void> {
    const user = await this.findWithPassword({ id: userId });
    if (!user) throw new UnauthorizedException('Usuario no válido');

    if (!(await verifyPassword(dto.passwordActual, user.passwordHash))) {
      throw new BadRequestException('La contraseña actual no es correcta');
    }

    if (dto.passwordActual === dto.passwordNueva) {
      throw new BadRequestException(
        'La nueva contraseña debe ser distinta de la actual',
      );
    }

    await this.userRepository.save({
      id: user.id,
      passwordHash: await hashPassword(dto.passwordNueva),
    });
  }

  async login(loginDto: LoginDto) {
    const user = await this.validateUser(loginDto.email, loginDto.password);
    if (!user) throw new UnauthorizedException('Credenciales inválidas');

    const payload = { sub: user.id, email: user.email, rol: user.rol };
    return {
      access_token: await this.jwtService.signAsync(payload),
      user,
    };
  }
}
