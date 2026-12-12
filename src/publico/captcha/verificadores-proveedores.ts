import { Logger } from '@nestjs/common';
import {
  PUNTUACION_MINIMA_CAPTCHA,
  type ProveedorCaptcha,
} from '../../config/configuracion-campamento';
import type { VerificadorCaptcha } from './verificador-captcha';

/** Tiempo máximo de espera de la respuesta del proveedor. */
export const TIMEOUT_CAPTCHA_MS = 5_000;

export interface OpcionesVerificador {
  secreto: string;
  clavePublica: string;
  /** Milisegundos antes de abandonar la petición (por defecto 5 s). */
  timeoutMs?: number;
  /** Implementación de `fetch`; los tests la sustituyen por una simulada. */
  fetch?: typeof fetch;
}

/** Campos comunes de la respuesta de `siteverify` en los tres proveedores. */
export interface RespuestaSiteverify {
  success?: unknown;
  /** Solo reCAPTCHA v3 (y hCaptcha Enterprise): 0.0 = bot, 1.0 = humano. */
  score?: unknown;
  'error-codes'?: unknown;
}

const logger = new Logger('Captcha');

/**
 * Nombre y mensaje del error (p. ej. `TimeoutError` de `AbortSignal.timeout`,
 * que es un DOMException). Nunca incluye el cuerpo enviado.
 */
function describirError(error: unknown): string {
  if (typeof error === 'object' && error !== null) {
    const { name, message } = error as { name?: unknown; message?: unknown };
    if (typeof name === 'string' || typeof message === 'string') {
      return [name, message].filter((p) => typeof p === 'string').join(': ');
    }
  }
  return 'error desconocido';
}

/**
 * Verificación común: `POST` form-urlencoded con `secret`, `response` y
 * `remoteip` al endpoint `siteverify` del proveedor. Cualquier problema
 * (token vacío, error de red, timeout, respuesta no válida) cuenta como
 * CAPTCHA no superado. Los logs nunca incluyen el secreto ni el token.
 */
export abstract class VerificadorSiteverify implements VerificadorCaptcha {
  abstract readonly proveedor: ProveedorCaptcha;
  protected abstract readonly url: string;
  readonly activo = true;
  readonly clavePublica: string;
  private readonly secreto: string;
  private readonly timeoutMs: number;
  private readonly fetch: typeof fetch;

  constructor(opciones: OpcionesVerificador) {
    this.secreto = opciones.secreto;
    this.clavePublica = opciones.clavePublica;
    this.timeoutMs = opciones.timeoutMs ?? TIMEOUT_CAPTCHA_MS;
    this.fetch =
      opciones.fetch ??
      ((url: Parameters<typeof fetch>[0], init?: RequestInit) =>
        fetch(url, init));
  }

  async verificar(token: string | undefined, ip?: string): Promise<boolean> {
    const limpio = token?.trim();
    if (!limpio) return false;

    const cuerpo = new URLSearchParams({
      secret: this.secreto,
      response: limpio,
    });
    if (ip) cuerpo.set('remoteip', ip);

    let datos: unknown;
    try {
      const respuesta = await this.fetch(this.url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: cuerpo.toString(),
        signal: AbortSignal.timeout(this.timeoutMs),
      });
      if (!respuesta.ok) {
        this.advertir(`respondió HTTP ${respuesta.status}`);
        return false;
      }
      datos = await respuesta.json();
    } catch (error) {
      this.advertir(`no se pudo consultar (${describirError(error)})`);
      return false;
    }

    if (typeof datos !== 'object' || datos === null || Array.isArray(datos)) {
      this.advertir('devolvió una respuesta no válida');
      return false;
    }
    return this.aceptar(datos);
  }

  /** Decide con la respuesta del proveedor. Por defecto basta `success`. */
  protected aceptar(datos: RespuestaSiteverify): boolean {
    if (datos.success === true) return true;
    if (datos.success !== false) {
      this.advertir('devolvió una respuesta sin "success"');
      return false;
    }
    const codigos = Array.isArray(datos['error-codes'])
      ? datos['error-codes'].filter((c) => typeof c === 'string')
      : [];
    // Un token caducado o falso es normal; un secreto mal configurado no.
    if (codigos.some((c) => c.includes('secret'))) {
      this.advertir(
        `rechazó el secreto (${codigos.join(', ')}): revisa CAPTCHA_SECRETO`,
      );
    } else {
      logger.debug(
        `${this.proveedor}: token rechazado (${codigos.join(', ') || 'sin código'})`,
      );
    }
    return false;
  }

  protected advertir(mensaje: string) {
    logger.warn(`Verificación de CAPTCHA (${this.proveedor}) ${mensaje}.`);
  }
}

/** Cloudflare Turnstile. */
export class VerificadorTurnstile extends VerificadorSiteverify {
  readonly proveedor = 'turnstile';
  protected readonly url =
    'https://challenges.cloudflare.com/turnstile/v0/siteverify';
}

/** hCaptcha. */
export class VerificadorHcaptcha extends VerificadorSiteverify {
  readonly proveedor = 'hcaptcha';
  protected readonly url = 'https://api.hcaptcha.com/siteverify';
}

/**
 * Google reCAPTCHA v2 y v3. En v3 la respuesta trae `score` y se exige que
 * llegue al mínimo configurado (`CAPTCHA_PUNTUACION_MINIMA`).
 */
export class VerificadorRecaptcha extends VerificadorSiteverify {
  readonly proveedor = 'recaptcha';
  protected readonly url = 'https://www.google.com/recaptcha/api/siteverify';
  readonly puntuacionMinima: number;

  constructor(opciones: OpcionesVerificador & { puntuacionMinima?: number }) {
    super(opciones);
    this.puntuacionMinima =
      opciones.puntuacionMinima ?? PUNTUACION_MINIMA_CAPTCHA;
  }

  protected aceptar(datos: RespuestaSiteverify): boolean {
    if (!super.aceptar(datos)) return false;
    if (datos.score === undefined) return true; // reCAPTCHA v2
    if (
      typeof datos.score !== 'number' ||
      datos.score < this.puntuacionMinima
    ) {
      logger.debug(
        `recaptcha: puntuación ${JSON.stringify(datos.score)} por debajo de ${this.puntuacionMinima}`,
      );
      return false;
    }
    return true;
  }
}
