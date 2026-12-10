import {
  BadRequestException,
  ConflictException,
  Injectable,
} from '@nestjs/common';
import { EntityManager, In, MoreThanOrEqual } from 'typeorm';
import { hoy, toDia } from '../common/fechas';
import { Comida } from '../comidas/entities/comida.entity';
import { Habitacione } from '../habitaciones/entities/habitacione.entity';
import { conMotivo } from '../historial/contexto';
import { HistorialService } from '../historial/historial.service';
import { DecisionesPrecioDto, OpcionPrecio } from './dto/decision-precio.dto';
import { ReservaComida } from './entities/reserva-comida.entity';
import { ReservaHabitacion } from './entities/reserva-habitacion.entity';
import { EstadoReserva } from './entities/reservacione.entity';

/** Estados en los que una reserva aún puede cambiar (si no ha terminado). */
export const ESTADOS_ABIERTOS: EstadoReserva[] = ['P', 'A'];

export type TipoElemento = 'habitacion' | 'comida';

export interface ReservaAfectada {
  reservacionId: number;
  nombreIglesia: string;
  fechaInicio: string;
  fechaFin: string;
  estado: EstadoReserva;
  /** Precio(s) que tiene hoy ese elemento en la reserva. */
  preciosEnReserva: number[];
  precioNuevo: number;
}

/**
 * Cambios de precio de comidas y habitaciones frente a las reservas que ya
 * las usan. Las reservas terminadas, rechazadas o canceladas nunca se tocan;
 * para cada reserva abierta (pendiente o aprobada que no ha terminado) hay que
 * decidir si toma el precio nuevo o mantiene el anterior.
 */
@Injectable()
export class PreciosReservaService {
  constructor(private readonly historialService: HistorialService) {}

  /** Reservas abiertas que usan el elemento con un precio distinto de `precioNuevo`. */
  async afectadas(
    manager: EntityManager,
    tipo: TipoElemento,
    elementoId: number,
    precioNuevo: number,
  ): Promise<ReservaAfectada[]> {
    const lineas = await this.lineasAbiertas(manager, tipo, elementoId);
    const porReserva = new Map<number, ReservaAfectada>();

    for (const linea of lineas) {
      const precio = this.precioDe(tipo, linea);
      if (precio === precioNuevo) continue;
      const reserva = linea.reservacion!;
      const afectada = porReserva.get(reserva.id) ?? {
        reservacionId: reserva.id,
        nombreIglesia: reserva.nombreIglesia,
        fechaInicio: toDia(reserva.fechaInicio),
        fechaFin: toDia(reserva.fechaFin),
        estado: reserva.estado,
        preciosEnReserva: [],
        precioNuevo,
      };
      if (!afectada.preciosEnReserva.includes(precio)) {
        afectada.preciosEnReserva.push(precio);
      }
      porReserva.set(reserva.id, afectada);
    }

    return [...porReserva.values()].sort(
      (a, b) => a.reservacionId - b.reservacionId,
    );
  }

  /**
   * Comprueba que haya una decisión para cada reserva afectada y devuelve la
   * decisión de cada una. Lanza 409 con la lista si falta alguna.
   */
  resolverDecisiones(
    afectadas: ReservaAfectada[],
    dto: DecisionesPrecioDto,
  ): Map<number, OpcionPrecio> {
    const ids = new Set(afectadas.map((afectada) => afectada.reservacionId));
    const decisiones = new Map<number, OpcionPrecio>();

    for (const decision of dto.decisionesPrecio ?? []) {
      if (!ids.has(decision.reservacionId)) {
        throw new BadRequestException(
          `La reserva ${decision.reservacionId} no está afectada por este cambio de precio`,
        );
      }
      decisiones.set(decision.reservacionId, decision.precio);
    }

    const pendientes = afectadas.filter(
      (afectada) =>
        !decisiones.has(afectada.reservacionId) && !dto.aplicarPrecioATodas,
    );
    if (pendientes.length > 0) {
      throw new ConflictException({
        statusCode: 409,
        error: 'Conflict',
        message:
          'El cambio de precio afecta a reservas actuales o futuras: indica para cada una si toma el precio nuevo o mantiene el anterior (decisionesPrecio o aplicarPrecioATodas)',
        reservasSinDecision: pendientes,
      });
    }

    for (const afectada of afectadas) {
      if (!decisiones.has(afectada.reservacionId)) {
        decisiones.set(afectada.reservacionId, dto.aplicarPrecioATodas!);
      }
    }
    return decisiones;
  }

  /**
   * Aplica las decisiones: con "nuevo" las líneas toman el precio y los datos
   * actuales del elemento; con "anterior" no cambian, pero la decisión queda
   * en el historial de la reserva.
   */
  async aplicarDecisiones(
    manager: EntityManager,
    tipo: TipoElemento,
    elemento: Habitacione | Comida,
    afectadas: ReservaAfectada[],
    decisiones: Map<number, OpcionPrecio>,
  ): Promise<void> {
    const etiqueta = this.etiqueta(tipo, elemento);

    for (const afectada of afectadas) {
      const opcion = decisiones.get(afectada.reservacionId);
      const anteriores = afectada.preciosEnReserva.join(', ');

      if (opcion === 'nuevo') {
        const lineas = await this.lineasDeReserva(
          manager,
          tipo,
          elemento.id,
          afectada.reservacionId,
        );
        for (const linea of lineas) {
          this.refrescar(tipo, linea, elemento);
        }
        await conMotivo(
          `Precio nuevo aplicado: ${etiqueta} de ${anteriores} a ${elemento.precioActual}`,
          () => manager.save(lineas),
        );
      } else {
        await conMotivo(
          `Se mantiene el precio anterior de ${etiqueta} (${anteriores}) aunque el nuevo es ${elemento.precioActual}`,
          () =>
            this.historialService.registrarDecision(
              manager,
              'reservacion',
              afectada.reservacionId,
              {
                [`${tipo}:${elemento.id}`]: {
                  antes: afectada.preciosEnReserva,
                  despues: afectada.preciosEnReserva,
                },
              },
            ),
        );
      }
    }
  }

  /**
   * Guarda un elemento del catálogo. Si su precio cambia, exige una decisión
   * para cada reserva abierta afectada y la aplica, todo en la misma
   * transacción: o se guarda todo o nada.
   */
  async guardarConDecisiones<T extends Habitacione | Comida>(
    manager: EntityManager,
    tipo: TipoElemento,
    elemento: T,
    precioAnterior: number,
    dto: DecisionesPrecioDto,
  ): Promise<T> {
    const cambiaPrecio = elemento.precioActual !== precioAnterior;
    if (!cambiaPrecio) {
      if (dto.decisionesPrecio?.length || dto.aplicarPrecioATodas) {
        throw new BadRequestException(
          'decisionesPrecio y aplicarPrecioATodas solo se usan cuando cambia precioActual',
        );
      }
      return manager.save(elemento);
    }

    const afectadas = await this.afectadas(
      manager,
      tipo,
      elemento.id,
      elemento.precioActual,
    );
    const decisiones = this.resolverDecisiones(afectadas, dto);
    const guardado = await manager.save(elemento);
    await this.aplicarDecisiones(
      manager,
      tipo,
      guardado,
      afectadas,
      decisiones,
    );
    return guardado;
  }

  /** IDs de reservas abiertas que usan el elemento. */
  async reservasAbiertasQueUsan(
    manager: EntityManager,
    tipo: TipoElemento,
    elementoId: number,
  ): Promise<number[]> {
    const lineas = await this.lineasAbiertas(manager, tipo, elementoId);
    return [...new Set(lineas.map((linea) => linea.reservacionId))].sort(
      (a, b) => a - b,
    );
  }

  /** Líneas del elemento en reservas abiertas (pendientes o aprobadas que no han terminado). */
  lineasAbiertas(
    manager: EntityManager,
    tipo: TipoElemento,
    elementoId: number,
  ): Promise<Array<ReservaHabitacion | ReservaComida>> {
    const where = {
      reservacion: {
        estado: In(ESTADOS_ABIERTOS),
        fechaFin: MoreThanOrEqual(hoy()),
      },
    };
    return tipo === 'habitacion'
      ? manager.find(ReservaHabitacion, {
          where: { ...where, habitacionId: elementoId },
          relations: { reservacion: true },
        })
      : manager.find(ReservaComida, {
          where: { ...where, comidaId: elementoId },
          relations: { reservacion: true },
        });
  }

  private lineasDeReserva(
    manager: EntityManager,
    tipo: TipoElemento,
    elementoId: number,
    reservacionId: number,
  ): Promise<Array<ReservaHabitacion | ReservaComida>> {
    return tipo === 'habitacion'
      ? manager.find(ReservaHabitacion, {
          where: { reservacionId, habitacionId: elementoId },
        })
      : manager.find(ReservaComida, {
          where: { reservacionId, comidaId: elementoId },
        });
  }

  private precioDe(
    tipo: TipoElemento,
    linea: ReservaHabitacion | ReservaComida,
  ): number {
    return tipo === 'habitacion'
      ? (linea as ReservaHabitacion).precioNoche
      : (linea as ReservaComida).precioPersona;
  }

  /** Copia en la línea el precio y las condiciones actuales del elemento. */
  private refrescar(
    tipo: TipoElemento,
    linea: ReservaHabitacion | ReservaComida,
    elemento: Habitacione | Comida,
  ): void {
    if (tipo === 'habitacion') {
      const habitacion = elemento as Habitacione;
      Object.assign(linea, {
        nombre: habitacion.nombre,
        capacidadMax: habitacion.capacidadMax,
        aireAcondicionado: habitacion.aireAcondicionado,
        precioNoche: habitacion.precioActual,
      });
    } else {
      const comida = elemento as Comida;
      Object.assign(linea, {
        nombre: comida.nombre,
        descripcion: comida.descripcion ?? null,
        numeroItem: comida.numeroItem,
        precioPersona: comida.precioActual,
      });
    }
  }

  private etiqueta(tipo: TipoElemento, elemento: Habitacione | Comida): string {
    if (tipo === 'habitacion') {
      return `habitación "${elemento.nombre}"`;
    }
    const comida = elemento as Comida;
    return `comida ${comida.tipoMenu}${comida.numeroItem} "${comida.nombre}"`;
  }
}
