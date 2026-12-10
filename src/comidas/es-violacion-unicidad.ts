import { QueryFailedError } from 'typeorm';

type DriverError = { code?: string; errno?: number; message?: string };

/**
 * Detecta si un error de TypeORM es una violación de restricción única,
 * tanto en Postgres (código 23505) como en SQLite (sqlite3/better-sqlite3
 * exponen `SQLITE_CONSTRAINT*`; sql.js solo da el mensaje).
 */
export function esViolacionUnicidad(error: unknown): boolean {
  if (!(error instanceof QueryFailedError)) {
    return false;
  }

  const driverError = (error.driverError ?? {}) as DriverError;
  const code = driverError.code ?? '';

  return (
    code === '23505' ||
    code === 'SQLITE_CONSTRAINT_UNIQUE' ||
    code === 'SQLITE_CONSTRAINT_PRIMARYKEY' ||
    /UNIQUE constraint failed/i.test(driverError.message ?? error.message)
  );
}
