import { existsSync } from 'node:fs';
import { DataSource } from 'typeorm';
import { buildPostgresOptions } from './postgres-options';

/**
 * DataSource para la CLI de TypeORM (scripts `migration:*` de package.json).
 * Las migraciones son SQL de PostgreSQL: en desarrollo con SQLite se sigue
 * usando `synchronize`. Usa `DATABASE_URL` si está definida y si no las
 * `DB_*`. Las variables de entorno del proceso tienen prioridad
 * sobre las del .env.
 */
if (existsSync('.env')) {
  process.loadEnvFile('.env');
}

export default new DataSource(
  buildPostgresOptions(process.env, { synchronize: false }),
);
