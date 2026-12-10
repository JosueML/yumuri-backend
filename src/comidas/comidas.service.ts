import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource, EntityManager } from 'typeorm';
import {
  CambioDePrecio,
  HistorialService,
} from '../historial/historial.service';
import {
  PreciosReservaService,
  ReservaAfectada,
} from '../reservaciones/precios-reserva.service';
import { CreateComidaDto } from './dto/create-comida.dto';
import { UpdateComidaDto } from './dto/update-comida.dto';
import { Comida } from './entities/comida.entity';
import { esViolacionUnicidad } from './es-violacion-unicidad';

/** "la reserva 3" / "las reservas 3, 5" */
export function describirReservas(ids: number[]): string {
  return ids.length === 1
    ? `la reserva ${ids[0]}`
    : `las reservas ${ids.join(', ')}`;
}

// Las validaciones de formato (tipo de menú, nombre, precio) las hacen los
// DTOs; aquí solo quedan las reglas que dependen de los datos guardados.
@Injectable()
export class ComidasService {
  constructor(
    @InjectDataSource() private readonly dataSource: DataSource,
    private readonly preciosReserva: PreciosReservaService,
    private readonly historialService: HistorialService,
  ) {}

  private async resolveNextNumeroItem(
    manager: EntityManager,
    tipoMenu: Comida['tipoMenu'],
  ): Promise<number> {
    // Incluye las eliminadas: un identificador (D3, M5...) nunca se reutiliza.
    const [ultima] = await manager.find(Comida, {
      where: { tipoMenu },
      order: { numeroItem: 'DESC' },
      take: 1,
      withDeleted: true,
    });
    return (ultima?.numeroItem ?? 0) + 1;
  }

  /**
   * Traduce a 409 la violación de la restricción única (tipoMenu,
   * numeroItem), que solo ocurre si dos peticiones simultáneas calculan el
   * mismo número de ítem.
   */
  private async conUnicidad<T>(
    comida: Comida,
    fn: () => Promise<T>,
  ): Promise<T> {
    try {
      return await fn();
    } catch (error) {
      if (esViolacionUnicidad(error)) {
        throw new ConflictException(
          `Ya existe un ítem con identificador ${comida.tipoMenu}${comida.numeroItem} ` +
            '(otra petición lo creó al mismo tiempo). Vuelve a intentarlo.',
        );
      }
      throw error;
    }
  }

  async create(createComidaDto: CreateComidaDto): Promise<Comida> {
    return this.dataSource.transaction(async (manager) => {
      const comida = manager.create(Comida, {
        tipoMenu: createComidaDto.tipoMenu,
        numeroItem: await this.resolveNextNumeroItem(
          manager,
          createComidaDto.tipoMenu,
        ),
        nombre: createComidaDto.nombre,
        descripcion: createComidaDto.descripcion,
        precioActual: createComidaDto.precioActual,
        activo: createComidaDto.activo ?? true,
      });
      return this.conUnicidad(comida, () => manager.save(comida));
    });
  }

  findAll(): Promise<Comida[]> {
    return this.dataSource.getRepository(Comida).find({ order: { id: 'ASC' } });
  }

  async findOne(id: number, manager?: EntityManager): Promise<Comida> {
    const comida = await (manager ?? this.dataSource.manager).findOne(Comida, {
      where: { id },
    });
    if (!comida) {
      throw new NotFoundException(`No se encontró la comida con id ${id}`);
    }
    return comida;
  }

  /** Reservas actuales o futuras que cambiarían si la comida pasa a costar `precio`. */
  async reservasAfectadas(
    id: number,
    precio: number,
  ): Promise<ReservaAfectada[]> {
    await this.findOne(id);
    return this.preciosReserva.afectadas(
      this.dataSource.manager,
      'comida',
      id,
      precio,
    );
  }

  async historialPrecios(id: number): Promise<CambioDePrecio[]> {
    await this.findOne(id);
    return this.historialService.preciosDe('comida', id);
  }

  async update(id: number, dto: UpdateComidaDto): Promise<Comida> {
    if (dto.numeroItem !== undefined) {
      throw new BadRequestException(
        'El número del ítem se asigna automáticamente por el sistema',
      );
    }

    return this.dataSource.transaction(async (manager) => {
      const actual = await this.findOne(id, manager);
      const precioAnterior = actual.precioActual;
      const tipoMenu = dto.tipoMenu ?? actual.tipoMenu;
      const cambiaTipo = tipoMenu !== actual.tipoMenu;

      if (cambiaTipo) {
        const reservas = await this.preciosReserva.reservasAbiertasQueUsan(
          manager,
          'comida',
          id,
        );
        if (reservas.length > 0) {
          throw new BadRequestException(
            `No se puede cambiar el tipo de menú de ${actual.tipoMenu}${actual.numeroItem}: ` +
              `está en el plan de comidas de ${describirReservas(reservas)} como tipo ${actual.tipoMenu}. ` +
              'Crea un ítem nuevo con el otro tipo y desactiva este (activo: false).',
          );
        }
      }

      manager.merge(Comida, actual, {
        tipoMenu,
        numeroItem: cambiaTipo
          ? await this.resolveNextNumeroItem(manager, tipoMenu)
          : actual.numeroItem,
        nombre: dto.nombre ?? actual.nombre,
        descripcion:
          dto.descripcion !== undefined ? dto.descripcion : actual.descripcion,
        precioActual: dto.precioActual ?? actual.precioActual,
        activo: dto.activo ?? actual.activo,
      });

      return this.conUnicidad(actual, () =>
        this.preciosReserva.guardarConDecisiones(
          manager,
          'comida',
          actual,
          precioAnterior,
          dto,
        ),
      );
    });
  }

  /**
   * Borrado lógico: deja de ofrecerse, pero las reservas pasadas y el
   * historial la conservan. No se permite si está en reservas abiertas.
   */
  async remove(id: number): Promise<{ deleted: boolean }> {
    await this.dataSource.transaction(async (manager) => {
      const comida = await this.findOne(id, manager);
      const reservas = await this.preciosReserva.reservasAbiertasQueUsan(
        manager,
        'comida',
        id,
      );
      if (reservas.length > 0) {
        throw new ConflictException(
          `No se puede eliminar ${comida.tipoMenu}${comida.numeroItem}: está en uso en ${describirReservas(reservas)}. ` +
            'Quítala de esas reservas o desactívala (activo: false) para que no se ofrezca en nuevas.',
        );
      }
      await manager.softRemove(comida);
    });
    return { deleted: true };
  }
}
