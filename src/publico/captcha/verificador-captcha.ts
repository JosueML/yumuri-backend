import type { ConfiguracionCaptcha } from '../../config/configuracion-campamento';
import {
  VerificadorHcaptcha,
  VerificadorRecaptcha,
  VerificadorTurnstile,
  type OpcionesVerificador,
} from './verificadores-proveedores';

/** Token de inyección del verificador de CAPTCHA activo. */
export const VERIFICADOR_CAPTCHA = Symbol('VERIFICADOR_CAPTCHA');

/**
 * Verifica el token de CAPTCHA que envía el frontend con la solicitud
 * pública. Proveedores disponibles y cómo activarlos: README.md en esta
 * carpeta.
 */
export interface VerificadorCaptcha {
  /** Nombre del proveedor, o `null` si no hay CAPTCHA. */
  readonly proveedor: string | null;
  /** Si el frontend debe mostrar el CAPTCHA y enviar `captchaToken`. */
  readonly activo: boolean;
  /** Clave pública del widget (site key), o `null` si no hay CAPTCHA. */
  readonly clavePublica: string | null;
  /** `true` si el token es válido (o si no se exige CAPTCHA). */
  verificar(token: string | undefined, ip?: string): Promise<boolean>;
}

/** Implementación por defecto: no exige nada. */
export class VerificadorCaptchaNulo implements VerificadorCaptcha {
  readonly proveedor = null;
  readonly activo = false;
  readonly clavePublica = null;

  verificar(): Promise<boolean> {
    return Promise.resolve(true);
  }
}

/**
 * Elige el verificador según la configuración ya validada en
 * ConfiguracionCampamentoService. `null` = sin CAPTCHA.
 */
export function crearVerificadorCaptcha(
  captcha: ConfiguracionCaptcha | null,
  opciones: Pick<OpcionesVerificador, 'fetch' | 'timeoutMs'> = {},
): VerificadorCaptcha {
  if (!captcha) return new VerificadorCaptchaNulo();
  const base: OpcionesVerificador = {
    secreto: captcha.secreto,
    clavePublica: captcha.clavePublica,
    ...opciones,
  };
  switch (captcha.proveedor) {
    case 'turnstile':
      return new VerificadorTurnstile(base);
    case 'recaptcha':
      return new VerificadorRecaptcha({
        ...base,
        puntuacionMinima: captcha.puntuacionMinima,
      });
    case 'hcaptcha':
      return new VerificadorHcaptcha(base);
    default: {
      const desconocido: never = captcha.proveedor;
      throw new Error(
        `Proveedor de CAPTCHA no implementado: ${desconocido as string}`,
      );
    }
  }
}
