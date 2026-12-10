import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { describirReservas } from '../comidas/comidas.service';
import { Reservacione } from '../reservaciones/entities/reservacione.entity';
import { CreateHabitacioneDto } from './dto/create-habitacione.dto';
import { UpdateHabitacioneDto } from './dto/update-habitacione.dto';
import { Habitacione } from './entities/habitacione.entity';

// Las validaciones de formato (nombre, capacidad, precio) las hacen los DTOs.
@Injectable()
export class HabitacionesService {
  constructor(
    @InjectRepository(Habitacione)
    private readonly habitacionRepository: Repository<Habitacione>,
    @InjectRepository(Reservacione)
    private readonly reservacionRepository: Repository<Reservacione>,
  ) {}

  async create(
    createHabitacioneDto: CreateHabitacioneDto,
  ): Promise<Habitacione> {
    const habitacion = this.habitacionRepository.create({
      nombre: createHabitacioneDto.nombre,
      aireAcondicionado: createHabitacioneDto.aireAcondicionado ?? false,
      capacidadMax: createHabitacioneDto.capacidadMax,
      descripcion: createHabitacioneDto.descripcion,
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
    const habitacion = await this.habitacionRepository.findOne({
      where: { id },
    });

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

    const payload = this.habitacionRepository.merge(actual, {
      nombre: updateHabitacioneDto.nombre ?? actual.nombre,
      capacidadMax: updateHabitacioneDto.capacidadMax ?? actual.capacidadMax,
      precioActual: updateHabitacioneDto.precioActual ?? actual.precioActual,
      aireAcondicionado:
        updateHabitacioneDto.aireAcondicionado ?? actual.aireAcondicionado,
      activo: updateHabitacioneDto.activo ?? actual.activo,
      descripcion:
        updateHabitacioneDto.descripcion !== undefined
          ? updateHabitacioneDto.descripcion
          : actual.descripcion,
    });

    return this.habitacionRepository.save(payload);
  }

  async remove(id: number): Promise<{ deleted: boolean }> {
    const habitacion = await this.findOne(id);
    const reservas = await this.reservacionRepository.find({
      select: { id: true },
      where: { habitaciones: { id } },
      loadEagerRelations: false,
      order: { id: 'ASC' },
    });

    if (reservas.length > 0) {
      throw new ConflictException(
        `No se puede eliminar la habitación "${habitacion.nombre}": está en uso en ` +
          `${describirReservas(reservas.map((reserva) => reserva.id))}. ` +
          'Desactívala (activo: false) para que no se ofrezca en nuevas reservas.',
      );
    }

    await this.habitacionRepository.delete(id);
    return { deleted: true };
  }
}
