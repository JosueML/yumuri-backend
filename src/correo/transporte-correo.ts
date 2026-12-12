import { createTransport, type Transporter } from 'nodemailer';
import type { ConfiguracionCorreo } from './configuracion-correo';

/** Token de inyección del transporte de correo. */
export const TRANSPORTE_CORREO = Symbol('TRANSPORTE_CORREO');

export interface MensajeCorreo {
  para: string[];
  asunto: string;
  texto: string;
  html: string;
  /** Dirección a la que se responde (p. ej. el email del campamento). */
  responderA?: string;
}

/**
 * Envía un correo ya compuesto. Es la única pieza que habla con el exterior:
 * en los tests se sustituye por una implementación simulada.
 */
export interface TransporteCorreo {
  enviar(mensaje: MensajeCorreo): Promise<void>;
}

/** Transporte SMTP real, con nodemailer. */
export class TransporteSmtp implements TransporteCorreo {
  private readonly transporter: Transporter;

  constructor(
    private readonly config: Extract<ConfiguracionCorreo, { activo: true }>,
  ) {
    this.transporter = createTransport({
      host: config.host,
      port: config.port,
      secure: config.secure,
      ...(config.auth ? { auth: config.auth } : {}),
      // Que un servidor lento no deje conexiones colgadas indefinidamente.
      connectionTimeout: 15_000,
      greetingTimeout: 15_000,
      socketTimeout: 30_000,
    });
  }

  async enviar(mensaje: MensajeCorreo): Promise<void> {
    await this.transporter.sendMail({
      from: this.config.remitente,
      to: mensaje.para,
      subject: mensaje.asunto,
      text: mensaje.texto,
      html: mensaje.html,
      ...(mensaje.responderA ? { replyTo: mensaje.responderA } : {}),
    });
  }
}
