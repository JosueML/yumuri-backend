import { join } from 'node:path';
import type { PostgresConnectionOptions } from 'typeorm/driver/postgres/PostgresConnectionOptions';
import type { EnvVars } from '../config/runtime-options';
import { ENTITIES, SUBSCRIBERS } from './entities';

/**
 * Carpeta de migraciones. Con ts-node (CLI en desarrollo) se cargan los .ts;
 * con la app compilada, los .js de dist (nunca los .d.ts).
 */
export const MIGRATIONS_GLOB = join(
  __dirname,
  '..',
  'migrations',
  __filename.endsWith('.ts') ? '*.ts' : '*.js',
);

const DATABASE_URL_PROTOCOLS = ['postgres:', 'postgresql:'];

/**
 * Valida `DATABASE_URL` y la devuelve sin espacios alrededor. Si no es válida
 * lanza un error que nunca incluye el valor recibido (contiene la contraseña).
 */
export function parseDatabaseUrl(raw: string): string {
  const url = raw.trim();
  const invalid = (motivo: string) =>
    new Error(
      `DATABASE_URL no es válida: ${motivo}. Formato esperado: ` +
        'postgresql://usuario:contraseña@host:5432/base ' +
        '(el valor no se muestra porque puede contener la contraseña).',
    );

  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    throw invalid('no es una URL');
  }
  if (!DATABASE_URL_PROTOCOLS.includes(parsed.protocol.toLowerCase())) {
    throw invalid('debe empezar por postgres:// o postgresql://');
  }
  if (!parsed.hostname) {
    throw invalid('falta el host');
  }
  return url;
}

/**
 * Conexión a Postgres compartida por la app y la CLI de TypeORM.
 *
 * Si `DATABASE_URL` está definida se usa la opción `url` de TypeORM y se
 * ignoran `DB_HOST`, `DB_PORT`, `DB_USERNAME`, `DB_PASSWORD` y `DB_NAME`
 * (sin mezclar sus valores por defecto con la URL). `DB_SSL` se respeta en
 * ambos casos.
 */
export function buildPostgresOptions(
  env: EnvVars,
  overrides: Partial<PostgresConnectionOptions> = {},
): PostgresConnectionOptions {
  const databaseUrl = env.DATABASE_URL?.trim();
  const connection: Partial<PostgresConnectionOptions> = databaseUrl
    ? { url: parseDatabaseUrl(databaseUrl) }
    : {
        host: env.DB_HOST || 'localhost',
        port: Number(env.DB_PORT || 5432),
        username: env.DB_USERNAME || 'postgres',
        password: env.DB_PASSWORD || 'postgres',
        database: env.DB_NAME || 'campamento',
      };

  return {
    type: 'postgres',
    ...connection,
    ssl: env.DB_SSL === 'true' ? { rejectUnauthorized: false } : false,
    entities: ENTITIES,
    subscribers: SUBSCRIBERS,
    migrations: [MIGRATIONS_GLOB],
    migrationsTableName: 'migraciones',
    logging: false,
    ...overrides,
  };
}
