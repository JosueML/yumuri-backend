import {
  BeforeApplicationShutdown,
  Injectable,
  Logger,
  OnApplicationBootstrap,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { hoy } from '../common/fechas';
import { parseBoolean } from '../config/runtime-options';
import { ReservacionesService } from './reservaciones.service';

/** Cada cuánto se buscan reservas aprobadas terminadas (además de al arrancar). */
export const INTERVALO_FINALIZACION_MS = 60 * 60 * 1000;

export interface ResultadoFinalizacion {
  /** Reservas que esta ejecución pasó a F. */
  finalizadas: number[];
  /** Reservas que dieron error (se reintentan en la siguiente ejecución). */
  errores: number[];
}

/**
 * Pasa a finalizada (F) cada reserva aprobada (A) cuya estancia terminó, es
 * decir, cuando hoy ≥ fechaFin (las fechas son el intervalo [inicio, fin) y
 * «hoy» sale de la zona horaria del servidor, `TZ`). Usa la misma lógica que
 * `POST /reservaciones/:id/finalizar`, así que queda en el historial, sin
 * actor y con el motivo «Finalización automática».
 *
 * Se ejecuta al arrancar y luego cada {@link INTERVALO_FINALIZACION_MS}.
 * `FINALIZAR_RESERVAS_AUTOMATICO=false` la desactiva.
 *
 * Es segura con ejecuciones solapadas y varias instancias: cada reserva se
 * finaliza en su propia transacción, comprobando de nuevo el estado (en
 * PostgreSQL con la fila bloqueada), así que nunca se finaliza dos veces; si
 * una falla se registra en el log y se sigue con las demás.
 */
@Injectable()
export class FinalizacionAutomaticaService
  implements OnApplicationBootstrap, BeforeApplicationShutdown
{
  private readonly logger = new Logger(FinalizacionAutomaticaService.name);
  private temporizador?: NodeJS.Timeout;
  private enCurso?: Promise<ResultadoFinalizacion>;

  constructor(
    private readonly reservaciones: ReservacionesService,
    private readonly configService: ConfigService,
  ) {}

  /** Valor de `FINALIZAR_RESERVAS_AUTOMATICO` (por defecto true). */
  get activa(): boolean {
    return parseBoolean(
      'FINALIZAR_RESERVAS_AUTOMATICO',
      this.configService.get<string>('FINALIZAR_RESERVAS_AUTOMATICO'),
      true,
    );
  }

  async onApplicationBootstrap(): Promise<void> {
    if (!this.activa) {
      this.logger.log(
        'Finalización automática de reservas desactivada (FINALIZAR_RESERVAS_AUTOMATICO=false).',
      );
      return;
    }
    await this.ejecutar();
    this.temporizador = setInterval(() => {
      void this.ejecutar();
    }, INTERVALO_FINALIZACION_MS);
    // No mantiene vivo el proceso por sí solo.
    this.temporizador.unref();
  }

  async beforeApplicationShutdown(): Promise<void> {
    clearInterval(this.temporizador);
    this.temporizador = undefined;
    // Deja terminar la ejecución en curso antes de que se cierre la base de datos.
    await this.enCurso;
  }

  /**
   * Finaliza las reservas aprobadas terminadas. Si ya hay una ejecución en
   * curso en esta instancia, devuelve esa en lugar de empezar otra. Nunca lanza.
   */
  ejecutar(): Promise<ResultadoFinalizacion> {
    this.enCurso ??= this.finalizarTerminadas().finally(() => {
      this.enCurso = undefined;
    });
    return this.enCurso;
  }

  private async finalizarTerminadas(): Promise<ResultadoFinalizacion> {
    const resultado: ResultadoFinalizacion = { finalizadas: [], errores: [] };
    let ids: number[];
    try {
      ids = await this.reservaciones.aprobadasTerminadas();
    } catch (error) {
      this.logger.error(
        `No se pudieron buscar las reservas a finalizar: ${(error as Error).message}`,
        (error as Error).stack,
      );
      return resultado;
    }

    for (const id of ids) {
      try {
        if (await this.reservaciones.finalizarAutomaticamente(id)) {
          resultado.finalizadas.push(id);
        }
      } catch (error) {
        resultado.errores.push(id);
        this.logger.error(
          `No se pudo finalizar automáticamente la reserva ${id}: ${(error as Error).message}`,
          (error as Error).stack,
        );
      }
    }

    if (resultado.finalizadas.length > 0) {
      this.logger.log(
        `Finalizadas automáticamente (hoy es ${hoy()}): reservas ${resultado.finalizadas.join(', ')}.`,
      );
    }
    return resultado;
  }
}
