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
export const PROVEEDORES_CAPTCHA: readonly string[] = [];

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
  captchaProveedor: string | null;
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

function parseCaptcha(valor: string | undefined): string | null {
  const normalizado = valor?.trim().toLowerCase();
  if (!normalizado) return null;
  if (!PROVEEDORES_CAPTCHA.includes(normalizado)) {
    throw new Error(
      `CAPTCHA_PROVEEDOR="${valor}" no está soportado todavía. ` +
        (PROVEEDORES_CAPTCHA.length
          ? `Valores posibles: ${PROVEEDORES_CAPTCHA.join(', ')}. `
          : 'Aún no hay ningún proveedor implementado: déjala vacía. ') +
        'Ver src/publico/captcha/README.md para añadir uno.',
    );
  }
  return normalizado;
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
    captchaProveedor: parseCaptcha(env.CAPTCHA_PROVEEDOR),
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
  'PUBLICO_SOLICITUDES_LIMITE',
  'PUBLICO_SOLICITUDES_VENTANA_MINUTOS',
  'PUBLICO_CONSULTAS_LIMITE',
  'PUBLICO_CONSULTAS_VENTANA_MINUTOS',
] as const;
