import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { CreateComidaDto } from './dto/create-comida.dto';
import { UpdateComidaDto } from './dto/update-comida.dto';
import { Comida } from './entities/comida.entity';

@Injectable()
export class ComidasService {
  constructor(
    @InjectRepository(Comida)
    private readonly comidaRepository: Repository<Comida>,
  ) {}

  private async resolveNextNumeroItem(
    tipoMenu: 'D' | 'M' | 'C',
  ): Promise<number> {
    const items =
      (await this.comidaRepository.find({
        where: { tipoMenu },
        order: { numeroItem: 'DESC' },
        take: 1,
      })) ?? [];

    return (items[0]?.numeroItem ?? 0) + 1;
  }

  async create(createComidaDto: CreateComidaDto): Promise<Comida> {
    if (!['D', 'M', 'C'].includes(createComidaDto.tipoMenu)) {
      throw new BadRequestException('El tipo de menú debe ser D, M o C');
    }

    if (!createComidaDto.nombre || !createComidaDto.nombre.trim()) {
      throw new BadRequestException('El nombre del ítem es obligatorio');
    }

    if (
      typeof createComidaDto.precioActual !== 'number' ||
      createComidaDto.precioActual < 0
    ) {
      throw new BadRequestException(
        'El precio debe ser un número válido y no negativo',
      );
    }

    const numeroItem = await this.resolveNextNumeroItem(createComidaDto.tipoMenu);

    const comida = this.comidaRepository.create({
      tipoMenu: createComidaDto.tipoMenu,
      numeroItem,
      nombre: createComidaDto.nombre.trim(),
      descripcion: createComidaDto.descripcion?.trim(),
      precioActual: createComidaDto.precioActual,
      activo: createComidaDto.activo ?? true,
    });

    return this.comidaRepository.save(comida);
  }

  async findAll(): Promise<Comida[]> {
    return this.comidaRepository.find({
      order: { id: 'ASC' },
    });
  }

  async findOne(id: number): Promise<Comida> {
    const comida = await this.comidaRepository.findOne({ where: { id } });

    if (!comida) {
      throw new NotFoundException(`No se encontró la comida con id ${id}`);
    }

    return comida;
  }

  async update(id: number, updateComidaDto: UpdateComidaDto): Promise<Comida> {
    const actual = await this.findOne(id);
    const tipoMenu = updateComidaDto.tipoMenu ?? actual.tipoMenu;
    const nombre = updateComidaDto.nombre ?? actual.nombre;
    const precioActual = updateComidaDto.precioActual ?? actual.precioActual;
    const activo = updateComidaDto.activo ?? actual.activo;
    const descripcion =
      updateComidaDto.descripcion !== undefined
        ? updateComidaDto.descripcion
        : actual.descripcion;

    if (updateComidaDto.numeroItem !== undefined) {
      throw new BadRequestException(
        'El número del ítem se asigna automáticamente por el sistema',
      );
    }

    if (!['D', 'M', 'C'].includes(tipoMenu)) {
      throw new BadRequestException('El tipo de menú debe ser D, M o C');
    }

    if (!nombre || !nombre.trim()) {
      throw new BadRequestException('El nombre del ítem es obligatorio');
    }

    if (typeof precioActual !== 'number' || precioActual < 0) {
      throw new BadRequestException('El precio no puede ser negativo');
    }

    const numeroItem =
      tipoMenu === actual.tipoMenu
        ? actual.numeroItem
        : await this.resolveNextNumeroItem(tipoMenu);

    const duplicado = await this.comidaRepository.findOne({
      where: {
        tipoMenu,
        numeroItem,
      },
    });

    if (duplicado && duplicado.id !== id) {
      throw new BadRequestException(
        `Ya existe un ítem con identificador ${tipoMenu}${numeroItem}`,
      );
    }

    const payload = this.comidaRepository.merge(actual, {
      tipoMenu,
      numeroItem,
      nombre: nombre.trim(),
      descripcion: descripcion?.trim(),
      precioActual,
      activo,
    });

    return this.comidaRepository.save(payload);
  }

  async remove(id: number): Promise<{ deleted: boolean }> {
    const result = await this.comidaRepository.delete(id);

    if (!result.affected || result.affected === 0) {
      throw new NotFoundException(`No se encontró la comida con id ${id}`);
    }

    return { deleted: true };
  }
}
