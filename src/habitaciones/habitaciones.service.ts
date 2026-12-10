import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource, EntityManager } from 'typeorm';
import { describirReservas } from '../comidas/comidas.service';
import {
  CambioDePrecio,
  HistorialService,
} from '../historial/historial.service';
import {
  PreciosReservaService,
  ReservaAfectada,
} from '../reservaciones/precios-reserva.service';
import { CreateHabitacioneDto } from './dto/create-habitacione.dto';
import { UpdateHabitacioneDto } from './dto/update-habitacione.dto';
import { Habitacione } from './entities/habitacione.entity';

// Las validaciones de formato (nombre, capacidad, precio) las hacen los DTOs.
@Injectable()
export class HabitacionesService {
  constructor(
    @InjectDataSource() private readonly dataSource: DataSource,
    private readonly preciosReserva: PreciosReservaService,
    private readonly historialService: HistorialService,
  ) {}

  create(dto: CreateHabitacioneDto): Promise<Habitacione> {
    const repositorio = this.dataSource.getRepository(Habitacione);
    return repositorio.save(
      repositorio.create({
        nombre: dto.nombre,
        aireAcondicionado: dto.aireAcondicionado ?? false,
        capacidadMax: dto.capacidadMax,
        descripcion: dto.descripcion,
        precioActual: dto.precioActual,
        activo: dto.activo ?? true,
      }),
    );
  }

  findAll(): Promise<Habitacione[]> {
    return this.dataSource
      .getRepository(Habitacione)
      .find({ order: { id: 'ASC' } });
  }

  async findOne(id: number, manager?: EntityManager): Promise<Habitacione> {
    const habitacion = await (manager ?? this.dataSource.manager).findOne(
      Habitacione,
      { where: { id } },
    );
    if (!habitacion) {
      throw new NotFoundException(`No se encontró la habitación con id ${id}`);
    }
    return habitacion;
  }

  /** Reservas actuales o futuras que cambiarían si la habitación pasa a costar `precio`. */
  async reservasAfectadas(
    id: number,
    precio: number,
  ): Promise<ReservaAfectada[]> {
    await this.findOne(id);
    return this.preciosReserva.afectadas(
      this.dataSource.manager,
      'habitacion',
      id,
      precio,
    );
  }

  async historialPrecios(id: number): Promise<CambioDePrecio[]> {
    await this.findOne(id);
    return this.historialService.preciosDe('habitacion', id);
  }

  async update(id: number, dto: UpdateHabitacioneDto): Promise<Habitacione> {
    return this.dataSource.transaction(async (manager) => {
      const actual = await this.findOne(id, manager);
      const precioAnterior = actual.precioActual;

      manager.merge(Habitacione, actual, {
        nombre: dto.nombre ?? actual.nombre,
        capacidadMax: dto.capacidadMax ?? actual.capacidadMax,
        precioActual: dto.precioActual ?? actual.precioActual,
        aireAcondicionado: dto.aireAcondicionado ?? actual.aireAcondicionado,
        activo: dto.activo ?? actual.activo,
        descripcion:
          dto.descripcion !== undefined ? dto.descripcion : actual.descripcion,
      });

      return this.preciosReserva.guardarConDecisiones(
        manager,
        'habitacion',
        actual,
        precioAnterior,
        dto,
      );
    });
  }

  /**
   * Borrado lógico: deja de ofrecerse, pero las reservas pasadas y el
   * historial la conservan. No se permite si está en reservas abiertas.
   */
  async remove(id: number): Promise<{ deleted: boolean }> {
    await this.dataSource.transaction(async (manager) => {
      const habitacion = await this.findOne(id, manager);
      const reservas = await this.preciosReserva.reservasAbiertasQueUsan(
        manager,
        'habitacion',
        id,
      );
      if (reservas.length > 0) {
        throw new ConflictException(
          `No se puede eliminar la habitación "${habitacion.nombre}": está en uso en ${describirReservas(reservas)}. ` +
            'Quítala de esas reservas o desactívala (activo: false) para que no se ofrezca en nuevas.',
        );
      }
      await manager.softRemove(habitacion);
    });
    return { deleted: true };
  }
}
