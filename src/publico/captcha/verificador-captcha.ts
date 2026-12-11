/** Token de inyección del verificador de CAPTCHA activo. */
export const VERIFICADOR_CAPTCHA = Symbol('VERIFICADOR_CAPTCHA');

/**
 * Verifica el token de CAPTCHA que envía el frontend con la solicitud
 * pública. Para añadir un proveedor (Turnstile, reCAPTCHA...) ver README.md
 * en esta carpeta.
 */
export interface VerificadorCaptcha {
  /** Nombre del proveedor, o `null` si no hay CAPTCHA. */
  readonly proveedor: string | null;
  /** Si el frontend debe mostrar el CAPTCHA y enviar `captchaToken`. */
  readonly activo: boolean;
  /** `true` si el token es válido (o si no se exige CAPTCHA). */
  verificar(token: string | undefined, ip?: string): Promise<boolean>;
}

/** Implementación por defecto: no exige nada. */
export class VerificadorCaptchaNulo implements VerificadorCaptcha {
  readonly proveedor = null;
  readonly activo = false;

  verificar(): Promise<boolean> {
    return Promise.resolve(true);
  }
}

/**
 * Elige el verificador según `CAPTCHA_PROVEEDOR` (ya validado en
 * ConfiguracionCampamentoService). Vacío = sin CAPTCHA.
 */
export function crearVerificadorCaptcha(
  proveedor: string | null,
): VerificadorCaptcha {
  switch (proveedor) {
    case null:
      return new VerificadorCaptchaNulo();
    // Aquí irán los proveedores reales, p. ej.:
    // case 'turnstile':
    //   return new VerificadorTurnstile(process.env.CAPTCHA_SECRETO ?? '');
    default:
      throw new Error(`Proveedor de CAPTCHA no implementado: ${proveedor}`);
  }
}
