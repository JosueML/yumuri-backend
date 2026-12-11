import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { EntityManager, Repository } from 'typeorm';
import { contextoActual } from './contexto';
import { CambiosHistorial, HistorialCambio } from './historial-cambio.entity';

export interface CambioDePrecio {
  fecha: Date;
  precioAnterior: number | null;
  precioNuevo: number | null;
  actorEmail?: string;
  motivo?: string;
}

@Injectable()
export class HistorialService {
  constructor(
    @InjectRepository(HistorialCambio)
    private readonly historialRepository: Repository<HistorialCambio>,
  ) {}

  /** Historial de una entidad, del más reciente al más antiguo. */
  deEntidad(entidad: string, entidadId: number): Promise<HistorialCambio[]> {
    return this.historialRepository.find({
      where: { entidad, entidadId },
      order: { fecha: 'DESC', id: 'DESC' },
    });
  }

  /** Historial completo de una reserva: la reserva y todas sus líneas. */
  deReserva(reservacionId: number): Promise<HistorialCambio[]> {
    return this.historialRepository.find({
      where: { reservacionId },
      order: { fecha: 'DESC', id: 'DESC' },
    });
  }

  /** Últimos cambios de todo el sistema, opcionalmente de un tipo de entidad. */
  recientes(entidad?: string, limite = 100): Promise<HistorialCambio[]> {
    return this.historialRepository.find({
      where: entidad ? { entidad } : {},
      order: { fecha: 'DESC', id: 'DESC' },
      take: limite,
    });
  }

  /** Cambios de `precioActual` de una comida o habitación, en orden cronológico. */
  async preciosDe(
    entidad: 'comida' | 'habitacion',
    entidadId: number,
  ): Promise<CambioDePrecio[]> {
    const registros = await this.historialRepository.find({
      where: { entidad, entidadId },
      order: { fecha: 'ASC', id: 'ASC' },
    });

    return registros
      .filter((registro) => registro.cambios?.precioActual !== undefined)
      .map((registro) => ({
        fecha: registro.fecha,
        precioAnterior: registro.cambios.precioActual.antes as number | null,
        precioNuevo: registro.cambios.precioActual.despues as number | null,
        actorEmail: registro.actorEmail,
        motivo: registro.motivo,
      }));
  }

  /** Registro manual para decisiones que no modifican columnas (p. ej. mantener un precio). */
  async registrarDecision(
    manager: EntityManager,
    entidad: string,
    entidadId: number,
    cambios: CambiosHistorial,
  ): Promise<void> {
    const { actorId, actorEmail, motivo, ip } = contextoActual();
    const repositorio = manager.getRepository(HistorialCambio);
    await repositorio.save(
      repositorio.create({
        entidad,
        entidadId,
        reservacionId: entidad === 'reservacion' ? entidadId : null,
        accion: 'decision_precio',
        cambios,
        actorId,
        actorEmail,
        motivo,
        ip: ip ?? null,
      }),
    );
  }
}
