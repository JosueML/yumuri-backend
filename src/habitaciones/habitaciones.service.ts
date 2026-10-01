import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { CreateHabitacioneDto } from './dto/create-habitacione.dto';
import { UpdateHabitacioneDto } from './dto/update-habitacione.dto';
import { Habitacione } from './entities/habitacione.entity';

@Injectable()
export class HabitacionesService {
  constructor(
    @InjectRepository(Habitacione)
    private readonly habitacionRepository: Repository<Habitacione>,
  ) {}

  async create(createHabitacioneDto: CreateHabitacioneDto): Promise<Habitacione> {
    if (!createHabitacioneDto.nombre || !createHabitacioneDto.nombre.trim()) {
      throw new BadRequestException(
        'El nombre de la habitación es obligatorio',
      );
    }

    if (
      !createHabitacioneDto.capacidadMax ||
      createHabitacioneDto.capacidadMax <= 0
    ) {
      throw new BadRequestException(
        'La capacidad máxima debe ser mayor que cero',
      );
    }

    if (
      typeof createHabitacioneDto.precioActual !== 'number' ||
      createHabitacioneDto.precioActual < 0
    ) {
      throw new BadRequestException(
        'El precio de la habitación debe ser un número válido',
      );
    }

    const habitacion = this.habitacionRepository.create({
      nombre: createHabitacioneDto.nombre.trim(),
      aireAcondicionado: createHabitacioneDto.aireAcondicionado ?? false,
      capacidadMax: createHabitacioneDto.capacidadMax,
      descripcion: createHabitacioneDto.descripcion?.trim(),
      precioActual: createHabitacioneDto.precioActual,
      activo: createHabitacioneDto.activo ?? true,
    });

    return this.habitacionRepository.save(habitacion);
  }

  async findAll(): Promise<Habitacione[]> {
    return this.habitacionRepository.find({
      order: { id: 'ASC' },
    });
  }

  async findOne(id: number): Promise<Habitacione> {
    const habitacion = await this.habitacionRepository.findOne({ where: { id } });

    if (!habitacion) {
      throw new NotFoundException(`No se encontró la habitación con id ${id}`);
    }

    return habitacion;
  }

  async update(
    id: number,
    updateHabitacioneDto: UpdateHabitacioneDto,
  ): Promise<Habitacione> {
    const actual = await this.findOne(id);
    const nombre = updateHabitacioneDto.nombre ?? actual.nombre;
    const capacidadMax =
      updateHabitacioneDto.capacidadMax ?? actual.capacidadMax;
    const precioActual =
      updateHabitacioneDto.precioActual ?? actual.precioActual;
    const aireAcondicionado =
      updateHabitacioneDto.aireAcondicionado ?? actual.aireAcondicionado;
    const activo = updateHabitacioneDto.activo ?? actual.activo;
    const descripcion =
      updateHabitacioneDto.descripcion !== undefined
        ? updateHabitacioneDto.descripcion
        : actual.descripcion;

    if (!nombre || !nombre.trim()) {
      throw new BadRequestException(
        'El nombre de la habitación es obligatorio',
      );
    }

    if (!capacidadMax || capacidadMax <= 0) {
      throw new BadRequestException(
        'La capacidad máxima debe ser mayor que cero',
      );
    }

    if (typeof precioActual !== 'number' || precioActual < 0) {
      throw new BadRequestException('El precio no puede ser negativo');
    }

    const payload = this.habitacionRepository.merge(actual, {
      nombre: nombre.trim(),
      capacidadMax,
      precioActual,
      aireAcondicionado,
      activo,
      descripcion: descripcion?.trim(),
    });

    return this.habitacionRepository.save(payload);
  }

  async remove(id: number): Promise<{ deleted: boolean }> {
    const result = await this.habitacionRepository.delete(id);

    if (!result.affected || result.affected === 0) {
      throw new NotFoundException(`No se encontró la habitación con id ${id}`);
    }

    return { deleted: true };
  }
}
