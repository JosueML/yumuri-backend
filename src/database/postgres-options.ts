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

/** Conexión a Postgres compartida por la app y la CLI de TypeORM. */
export function buildPostgresOptions(
  env: EnvVars,
  overrides: Partial<PostgresConnectionOptions> = {},
): PostgresConnectionOptions {
  return {
    type: 'postgres',
    host: env.DB_HOST || 'localhost',
    port: Number(env.DB_PORT || 5432),
    username: env.DB_USERNAME || 'postgres',
    password: env.DB_PASSWORD || 'postgres',
    database: env.DB_NAME || 'campamento',
    ssl: env.DB_SSL === 'true' ? { rejectUnauthorized: false } : false,
    entities: ENTITIES,
    subscribers: SUBSCRIBERS,
    migrations: [MIGRATIONS_GLOB],
    migrationsTableName: 'migraciones',
    logging: false,
    ...overrides,
  };
}
