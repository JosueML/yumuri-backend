import { EnvVars, parseBoolean } from './runtime-options';

/**
 * Qué hacer cuando una solicitud (o un cambio de fechas) coincide con otras
 * reservas. La exclusividad de las aprobadas/finalizadas (A/F) al aprobar se
 * mantiene siempre, sea cual sea el modo.
 * - `permitir`: se aceptan solicitudes aunque coincidan con cualquier otra.
 * - `bloquear_aprobadas`: se rechazan (409) si coinciden con una reserva A/F.
 * - `bloquear_todas`: se rechazan (409) si coinciden con cualquier P/A/F.
 */
export const MODOS_COINCIDENCIAS = [
  'permitir',
  'bloquear_aprobadas',
  'bloquear_todas',
] as const;
export type ModoCoincidencias = (typeof MODOS_COINCIDENCIAS)[number];

/** Proveedores de CAPTCHA implementados. Vacío = sin CAPTCHA. */
export const PROVEEDORES_CAPTCHA = [
  'turnstile',
  'recaptcha',
  'hcaptcha',
] as const;
export type ProveedorCaptcha = (typeof PROVEEDORES_CAPTCHA)[number];

/** Puntuación mínima por defecto de reCAPTCHA v3 (`CAPTCHA_PUNTUACION_MINIMA`). */
export const PUNTUACION_MINIMA_CAPTCHA = 0.5;

/**
 * CAPTCHA activo. El secreto solo se usa para hablar con el proveedor y nunca
 * se devuelve en ninguna respuesta.
 */
export interface ConfiguracionCaptcha {
  proveedor: ProveedorCaptcha;
  secreto: string;
  /** Clave pública del widget (site key); la expone `GET /publico/configuracion`. */
  clavePublica: string;
  /** Mínimo exigido cuando la respuesta trae `score` (reCAPTCHA v3). */
  puntuacionMinima: number;
}

export interface LimitePeticiones {
  /** Peticiones permitidas por IP dentro de la ventana. */
  limite: number;
  /** Duración de la ventana en milisegundos. */
  ventanaMs: number;
}

export interface ConfiguracionCampamento {
  nombre: string;
  direccion: string | null;
  telefono: string | null;
  email: string | null;
  /** Mínimo de participantes de una reserva (lo exige la validación del DTO). */
  personasMinimas: number;
  /** Máximo opcional de personas por reserva (`campamento.capacidadMaximaTotal`). */
  capacidadMaximaTotal: number | null;
  coincidencias: ModoCoincidencias;
  solicitudPublicaHabilitada: boolean;
  disponibilidadPublica: boolean;
  preciosPublicos: boolean;
  /** `null` si `CAPTCHA_PROVEEDOR` está vacío (sin CAPTCHA). */
  captcha: ConfiguracionCaptcha | null;
  limites: {
    solicitudes: LimitePeticiones;
    consultas: LimitePeticiones;
  };
}

/** Valores de `config.yaml` (sección `campamento`) que sirven de base. */
export interface CampamentoYaml {
  nombre?: unknown;
  direccion?: unknown;
  telefono?: unknown;
  email?: unknown;
  capacidadMaximaTotal?: unknown;
}

export const PERSONAS_MINIMAS = 80;
/** Rango máximo (en días) de una consulta pública de disponibilidad. */
export const MAX_DIAS_CONSULTA = 366;

const texto = (valor: unknown): string | null => {
  if (typeof valor !== 'string' && typeof valor !== 'number') return null;
  const limpio = String(valor).trim();
  return limpio.length > 0 ? limpio : null;
};

/** Variable de entorno con prioridad sobre el YAML; vacía cuenta como no definida. */
const conPrioridad = (env: string | undefined, yaml: unknown) =>
  texto(env) ?? texto(yaml);

function parseModo(valor: string | undefined): ModoCoincidencias {
  const normalizado = valor?.trim().toLowerCase();
  if (!normalizado) return 'permitir';
  if ((MODOS_COINCIDENCIAS as readonly string[]).includes(normalizado)) {
    return normalizado as ModoCoincidencias;
  }
  throw new Error(
    `Valor inválido para RESERVAS_COINCIDENCIAS: "${valor}". Usa uno de: ${MODOS_COINCIDENCIAS.join(', ')}.`,
  );
}

function parseEnteroPositivo(
  nombre: string,
  valor: string | undefined,
  porDefecto: number,
): number {
  const normalizado = valor?.trim();
  if (!normalizado) return porDefecto;
  const numero = Number(normalizado);
  if (!Number.isInteger(numero) || numero < 1) {
    throw new Error(
      `Valor inválido para ${nombre}: "${valor}". Debe ser un número entero mayor que 0.`,
    );
  }
  return numero;
}

function parsePuntuacion(valor: string | undefined): number {
  const normalizado = valor?.trim();
  if (!normalizado) return PUNTUACION_MINIMA_CAPTCHA;
  const numero = Number(normalizado);
  if (!Number.isFinite(numero) || numero < 0 || numero > 1) {
    throw new Error(
      `Valor inválido para CAPTCHA_PUNTUACION_MINIMA: "${valor}". Debe ser un número entre 0 y 1 (p. ej. 0.5).`,
    );
  }
  return numero;
}

function parseCaptcha(env: EnvVars): ConfiguracionCaptcha | null {
  const valor = env.CAPTCHA_PROVEEDOR;
  const normalizado = valor?.trim().toLowerCase();
  if (!normalizado) return null;
  if (!(PROVEEDORES_CAPTCHA as readonly string[]).includes(normalizado)) {
    throw new Error(
      `CAPTCHA_PROVEEDOR="${valor}" no está soportado. ` +
        `Valores posibles: ${PROVEEDORES_CAPTCHA.join(', ')} (o vacío para desactivar el CAPTCHA).`,
    );
  }
  const secreto = texto(env.CAPTCHA_SECRETO);
  const clavePublica = texto(env.CAPTCHA_CLAVE_PUBLICA);
  const faltan = [
    secreto ? null : 'CAPTCHA_SECRETO',
    clavePublica ? null : 'CAPTCHA_CLAVE_PUBLICA',
  ].filter((nombre): nombre is string => nombre !== null);
  if (!secreto || !clavePublica) {
    throw new Error(
      `CAPTCHA_PROVEEDOR="${normalizado}" necesita ${faltan.join(' y ')}. ` +
        'Copia la clave secreta y la clave pública (site key) del panel del proveedor, ' +
        'o deja CAPTCHA_PROVEEDOR vacío para desactivar el CAPTCHA.',
    );
  }
  return {
    proveedor: normalizado as ProveedorCaptcha,
    secreto,
    clavePublica,
    puntuacionMinima: parsePuntuacion(env.CAPTCHA_PUNTUACION_MINIMA),
  };
}

function parseCapacidad(valor: unknown): number | null {
  if (valor === undefined || valor === null || valor === '') return null;
  const numero = Number(valor);
  if (!Number.isInteger(numero) || numero < 1) {
    throw new Error(
      `Valor inválido para campamento.capacidadMaximaTotal en config.yaml: ${JSON.stringify(valor)}.`,
    );
  }
  return numero;
}

/**
 * Lee y valida la configuración general del campamento. Las variables de
 * entorno tienen prioridad sobre `config.yaml`. Un valor inválido lanza un
 * error con la explicación, para que la app no arranque mal configurada.
 */
export function resolverConfiguracionCampamento(
  env: EnvVars,
  yaml: CampamentoYaml = {},
): ConfiguracionCampamento {
  return {
    nombre:
      conPrioridad(env.CAMPAMENTO_NOMBRE, yaml.nombre) ?? 'Campamento Yumuri',
    direccion: conPrioridad(env.CAMPAMENTO_DIRECCION, yaml.direccion),
    telefono: conPrioridad(env.CAMPAMENTO_TELEFONO, yaml.telefono),
    email: conPrioridad(env.CAMPAMENTO_EMAIL, yaml.email),
    personasMinimas: PERSONAS_MINIMAS,
    capacidadMaximaTotal: parseCapacidad(yaml.capacidadMaximaTotal),
    coincidencias: parseModo(env.RESERVAS_COINCIDENCIAS),
    solicitudPublicaHabilitada: parseBoolean(
      'SOLICITUD_PUBLICA_HABILITADA',
      env.SOLICITUD_PUBLICA_HABILITADA,
      true,
    ),
    disponibilidadPublica: parseBoolean(
      'DISPONIBILIDAD_PUBLICA',
      env.DISPONIBILIDAD_PUBLICA,
      true,
    ),
    preciosPublicos: parseBoolean(
      'PRECIOS_PUBLICOS',
      env.PRECIOS_PUBLICOS,
      true,
    ),
    captcha: parseCaptcha(env),
    limites: resolverLimitesPublicos(env),
  };
}

/**
 * Límites por IP de los endpoints públicos. Se usa también desde los
 * decoradores `@Throttle`, que se evalúan en cada petición.
 */
export function resolverLimitesPublicos(env: EnvVars) {
  const minuto = 60_000;
  return {
    solicitudes: {
      limite: parseEnteroPositivo(
        'PUBLICO_SOLICITUDES_LIMITE',
        env.PUBLICO_SOLICITUDES_LIMITE,
        5,
      ),
      ventanaMs:
        parseEnteroPositivo(
          'PUBLICO_SOLICITUDES_VENTANA_MINUTOS',
          env.PUBLICO_SOLICITUDES_VENTANA_MINUTOS,
          60,
        ) * minuto,
    },
    consultas: {
      limite: parseEnteroPositivo(
        'PUBLICO_CONSULTAS_LIMITE',
        env.PUBLICO_CONSULTAS_LIMITE,
        60,
      ),
      ventanaMs:
        parseEnteroPositivo(
          'PUBLICO_CONSULTAS_VENTANA_MINUTOS',
          env.PUBLICO_CONSULTAS_VENTANA_MINUTOS,
          1,
        ) * minuto,
    },
  };
}

/** Variables que lee `resolverConfiguracionCampamento`. */
export const VARIABLES_CAMPAMENTO = [
  'CAMPAMENTO_NOMBRE',
  'CAMPAMENTO_DIRECCION',
  'CAMPAMENTO_TELEFONO',
  'CAMPAMENTO_EMAIL',
  'RESERVAS_COINCIDENCIAS',
  'SOLICITUD_PUBLICA_HABILITADA',
  'DISPONIBILIDAD_PUBLICA',
  'PRECIOS_PUBLICOS',
  'CAPTCHA_PROVEEDOR',
  'CAPTCHA_SECRETO',
  'CAPTCHA_CLAVE_PUBLICA',
  'CAPTCHA_PUNTUACION_MINIMA',
  'PUBLICO_SOLICITUDES_LIMITE',
  'PUBLICO_SOLICITUDES_VENTANA_MINUTOS',
  'PUBLICO_CONSULTAS_LIMITE',
  'PUBLICO_CONSULTAS_VENTANA_MINUTOS',
] as const;
