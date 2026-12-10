/**
 * Interpretación de las variables de entorno que controlan el arranque
 * (CORS, Swagger, synchronize de TypeORM). Son funciones puras: reciben un
 * objeto con las variables y devuelven la configuración junto con los avisos
 * que el llamador debe registrar, de modo que se pueden probar sin levantar la app.
 */

export type EnvVars = Record<string, string | undefined>;

export interface CorsResolution {
  /** Lista de orígenes permitidos, `true` (cualquiera) o `false` (ninguno). */
  origin: string[] | boolean;
  credentials: boolean;
  warning?: string;
}

export interface SynchronizeResolution {
  synchronize: boolean;
  warning?: string;
}

const TRUE_VALUES = ['true', '1', 'yes', 'si', 'sí', 'on'];
const FALSE_VALUES = ['false', '0', 'no', 'off'];

export function isProduction(env: EnvVars): boolean {
  return env.NODE_ENV?.trim().toLowerCase() === 'production';
}

/**
 * Convierte una variable a booleano. Vacía o ausente devuelve `defaultValue`;
 * un valor no reconocido lanza un error para no arrancar con una configuración ambigua.
 */
export function parseBoolean(
  name: string,
  value: string | undefined,
  defaultValue: boolean,
): boolean {
  const normalized = value?.trim().toLowerCase();
  if (!normalized) {
    return defaultValue;
  }
  if (TRUE_VALUES.includes(normalized)) {
    return true;
  }
  if (FALSE_VALUES.includes(normalized)) {
    return false;
  }
  throw new Error(`Valor inválido para ${name}: "${value}". Usa true o false.`);
}

/** Separa `CORS_ORIGINS` por comas, recorta espacios y quita barras finales y duplicados. */
export function parseOriginList(value: string | undefined): string[] {
  if (!value) {
    return [];
  }
  const origins = value
    .split(',')
    .map((origin) => origin.trim().replace(/\/+$/, ''))
    .filter((origin) => origin.length > 0);
  return [...new Set(origins)];
}

export function resolveCorsOptions(env: EnvVars): CorsResolution {
  const origins = parseOriginList(env.CORS_ORIGINS);

  if (origins.length > 0) {
    return { origin: origins, credentials: true };
  }

  if (isProduction(env)) {
    return {
      origin: false,
      credentials: false,
      warning:
        'CORS_ORIGINS no está definida: en producción no se permite ningún origen externo (CORS desactivado).',
    };
  }

  return { origin: true, credentials: false };
}

export function resolveSwaggerEnabled(env: EnvVars): boolean {
  return parseBoolean(
    'SWAGGER_ENABLED',
    env.SWAGGER_ENABLED,
    !isProduction(env),
  );
}

export function resolveDbSynchronize(env: EnvVars): SynchronizeResolution {
  const production = isProduction(env);
  const synchronize = parseBoolean(
    'DB_SYNCHRONIZE',
    env.DB_SYNCHRONIZE,
    !production,
  );

  if (synchronize && production) {
    return {
      synchronize,
      warning:
        'DB_SYNCHRONIZE está activo en producción: TypeORM modificará el esquema automáticamente y puede perder datos. Usa migraciones.',
    };
  }

  return { synchronize };
}

/**
 * Si la app aplica las migraciones pendientes al arrancar (solo PostgreSQL).
 * Por defecto lo hace siempre que `synchronize` esté desactivado, para que una
 * base de datos nueva en producción tenga sus tablas sin pasos manuales.
 */
export function resolveDbMigrationsRun(
  env: EnvVars,
  synchronize: boolean,
): boolean {
  const migrationsRun = parseBoolean(
    'DB_MIGRATIONS_RUN',
    env.DB_MIGRATIONS_RUN,
    !synchronize,
  );
  if (migrationsRun && synchronize) {
    throw new Error(
      'DB_MIGRATIONS_RUN y DB_SYNCHRONIZE no pueden estar activos a la vez: elige uno de los dos.',
    );
  }
  return migrationsRun;
}
