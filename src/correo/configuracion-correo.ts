import { EnvVars, parseBoolean } from '../config/runtime-options';

/** Configuración SMTP ya validada. Sin `SMTP_HOST` el correo está desactivado. */
export type ConfiguracionCorreo =
  | { activo: false }
  | {
      activo: true;
      host: string;
      port: number;
      secure: boolean;
      /** Usuario y contraseña; `null` si el servidor no pide autenticación. */
      auth: { user: string; pass: string } | null;
      /** Dirección «De» de todos los correos. */
      remitente: string;
      /** Destinatarios de los avisos al personal (puede estar vacía). */
      avisosPersonal: string[];
    };

/** Variables que lee `resolverConfiguracionCorreo`. */
export const VARIABLES_CORREO = [
  'SMTP_HOST',
  'SMTP_PORT',
  'SMTP_SECURE',
  'SMTP_USER',
  'SMTP_PASSWORD',
  'EMAIL_REMITENTE',
  'EMAIL_AVISOS_PERSONAL',
] as const;

// Comprobación sencilla: algo@algo.algo, sin espacios. El servidor SMTP valida el resto.
const EMAIL = /^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/;

const limpio = (valor: string | undefined) => valor?.trim() || undefined;

/** Acepta `correo@dominio` o `Nombre <correo@dominio>`. */
function esRemitenteValido(valor: string): boolean {
  const conNombre = /^[^<>]*<([^<>]+)>$/.exec(valor);
  return EMAIL.test(conNombre ? conNombre[1].trim() : valor);
}

/** Separa direcciones por comas o punto y coma, sin vacías ni duplicadas. */
export function parseListaEmails(valor: string | undefined): string[] {
  if (!valor) return [];
  const lista = valor
    .split(/[,;]/)
    .map((email) => email.trim())
    .filter((email) => email.length > 0);
  return [...new Set(lista)];
}

function error(mensaje: string): Error {
  return new Error(
    `Configuración de correo inválida: ${mensaje} ` +
      'Revisa las variables SMTP_* y EMAIL_* (o quita SMTP_HOST para desactivar el correo).',
  );
}

/**
 * Lee y valida la configuración SMTP. Sin `SMTP_HOST` devuelve `{ activo: false }`.
 * Con `SMTP_HOST` y algo obligatorio ausente o inválido lanza un error para
 * que la app no arranque. El mensaje nunca incluye la contraseña.
 */
export function resolverConfiguracionCorreo(env: EnvVars): ConfiguracionCorreo {
  const host = limpio(env.SMTP_HOST);
  if (!host) return { activo: false };

  const textoPuerto = limpio(env.SMTP_PORT);
  const port = textoPuerto === undefined ? 587 : Number(textoPuerto);
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw error(
      `SMTP_PORT="${env.SMTP_PORT}" no es un puerto válido (1-65535).`,
    );
  }

  let secure: boolean;
  try {
    secure = parseBoolean('SMTP_SECURE', env.SMTP_SECURE, port === 465);
  } catch (e) {
    throw error((e as Error).message);
  }

  const user = limpio(env.SMTP_USER);
  // La contraseña no se recorta: podría tener espacios a propósito.
  const pass = env.SMTP_PASSWORD || undefined;
  if (user && !pass) {
    throw error('SMTP_USER está definida pero falta SMTP_PASSWORD.');
  }
  if (pass && !user) {
    throw error('SMTP_PASSWORD está definida pero falta SMTP_USER.');
  }

  const remitente = limpio(env.EMAIL_REMITENTE);
  if (!remitente) {
    throw error(
      'falta EMAIL_REMITENTE (la dirección «De» de los correos, p. ej. "Campamento <reservas@ejemplo.com>").',
    );
  }
  if (!esRemitenteValido(remitente)) {
    throw error(`EMAIL_REMITENTE="${remitente}" no es una dirección válida.`);
  }

  const avisosPersonal = parseListaEmails(env.EMAIL_AVISOS_PERSONAL);
  const invalidas = avisosPersonal.filter((email) => !EMAIL.test(email));
  if (invalidas.length > 0) {
    throw error(
      `EMAIL_AVISOS_PERSONAL contiene direcciones inválidas: ${invalidas.join(', ')}.`,
    );
  }

  return {
    activo: true,
    host,
    port,
    secure,
    auth: user && pass ? { user, pass } : null,
    remitente,
    avisosPersonal,
  };
}
