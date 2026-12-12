import { Inject, Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { codigoSolicitud } from '../common/codigo-solicitud';
import { ConfiguracionCampamentoService } from '../config/configuracion-campamento.service';
import type { ConfiguracionCorreo } from './configuracion-correo';
import {
  CorreoCompuesto,
  correoNuevaSolicitudPersonal,
  correoReservaCancelada,
  correoSolicitudAprobada,
  correoSolicitudRecibida,
  correoSolicitudRechazada,
  DatosCampamento,
  DatosReserva,
} from './plantillas-correo';
import { TRANSPORTE_CORREO, type TransporteCorreo } from './transporte-correo';

/** Token de inyección de la configuración de correo ya validada. */
export const CONFIGURACION_CORREO = Symbol('CONFIGURACION_CORREO');

/** Reserva con el motivo del último rechazo o cancelación. */
type ReservaConMotivo = DatosReserva & { motivoEstado?: string | null };

/**
 * Avisos por correo de los cambios de una reserva. Todos los métodos vuelven
 * al instante: el envío se hace en segundo plano y un fallo solo queda en el
 * log, nunca afecta a la operación que lo disparó. Sin configuración SMTP no
 * hace nada.
 */
@Injectable()
export class NotificacionesService implements OnModuleInit {
  private readonly logger = new Logger('Correo');
  private readonly enCurso = new Set<Promise<void>>();

  constructor(
    @Inject(CONFIGURACION_CORREO) private readonly config: ConfiguracionCorreo,
    @Inject(TRANSPORTE_CORREO)
    private readonly transporte: TransporteCorreo | null,
    private readonly campamento: ConfiguracionCampamentoService,
  ) {}

  get activo(): boolean {
    return this.config.activo && this.transporte !== null;
  }

  onModuleInit(): void {
    const c = this.config;
    if (!c.activo) {
      this.logger.warn(
        'Correo desactivado: SMTP_HOST no está definida, no se enviará ningún correo.',
      );
      return;
    }
    // Nunca se registra la contraseña.
    this.logger.log(
      `Correo activado: SMTP ${c.host}:${c.port} (${c.secure ? 'TLS' : 'STARTTLS si el servidor lo ofrece'}` +
        `${c.auth ? `, usuario ${c.auth.user}` : ', sin autenticación'}), remitente ${c.remitente}.`,
    );
    if (c.avisosPersonal.length === 0) {
      this.logger.warn(
        'EMAIL_AVISOS_PERSONAL no está definida: el personal no recibirá avisos de nuevas solicitudes.',
      );
    }
  }

  // ------------------------------------------------------------- eventos

  /** Solicitud pública guardada: acuse a la iglesia y aviso al personal. */
  solicitudPublicaRecibida(reserva: DatosReserva): void {
    this.aIglesia(reserva, 'solicitud recibida', (c) =>
      correoSolicitudRecibida(reserva, c),
    );
    if (this.config.activo) {
      this.programar(
        this.config.avisosPersonal,
        `aviso al personal de ${codigoSolicitud(reserva.id)}`,
        (c) => correoNuevaSolicitudPersonal(reserva, c),
      );
    }
  }

  reservaAprobada(reserva: DatosReserva): void {
    this.aIglesia(reserva, 'reserva aprobada', (c) =>
      correoSolicitudAprobada(reserva, c),
    );
  }

  reservaRechazada(reserva: ReservaConMotivo): void {
    this.aIglesia(reserva, 'solicitud rechazada', (c) =>
      correoSolicitudRechazada(reserva, reserva.motivoEstado, c),
    );
  }

  reservaCancelada(reserva: ReservaConMotivo): void {
    this.aIglesia(reserva, 'reserva cancelada', (c) =>
      correoReservaCancelada(reserva, reserva.motivoEstado, c),
    );
  }

  /** Espera a que terminen los envíos en curso (para tests y el apagado). */
  async esperarEnvios(): Promise<void> {
    while (this.enCurso.size > 0) {
      await Promise.allSettled([...this.enCurso]);
    }
  }

  // -------------------------------------------------------------- ayudas

  private aIglesia(
    reserva: DatosReserva,
    evento: string,
    componer: (c: DatosCampamento) => CorreoCompuesto,
  ): void {
    const email = reserva.emailContacto?.trim();
    if (!email) return;
    this.programar(
      [email],
      `${evento} (${codigoSolicitud(reserva.id)})`,
      componer,
    );
  }

  /**
   * Compone el correo ahora (con los datos de este momento) y lo envía en
   * segundo plano, después de que la operación haya respondido.
   */
  private programar(
    para: string[],
    descripcion: string,
    componer: (c: DatosCampamento) => CorreoCompuesto,
  ): void {
    if (!this.activo || para.length === 0) return;
    const transporte = this.transporte as TransporteCorreo;

    let correo: CorreoCompuesto;
    const campamento = this.campamento.valores;
    try {
      correo = componer(campamento);
    } catch (error) {
      this.registrarError(descripcion, error);
      return;
    }

    const envio = new Promise<void>((resolve) => setImmediate(resolve))
      .then(() =>
        transporte.enviar({
          para,
          ...correo,
          ...(campamento.email ? { responderA: campamento.email } : {}),
        }),
      )
      .then(
        () => this.logger.log(`Correo enviado: ${descripcion}`),
        (error) => this.registrarError(descripcion, error),
      )
      .finally(() => this.enCurso.delete(envio));
    this.enCurso.add(envio);
  }

  private registrarError(descripcion: string, error: unknown): void {
    const detalle = error instanceof Error ? error.message : String(error);
    this.logger.error(
      `No se pudo enviar el correo: ${descripcion}. ${detalle}`,
    );
  }
}
