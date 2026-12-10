import { ValueTransformer } from 'typeorm';

/**
 * Columnas `decimal`: Postgres las devuelve como string para no perder
 * precisión. Este transformer las convierte a `number` al leer, para que la
 * API siga respondiendo números (con 2 decimales basta la precisión de un
 * double). Si en el futuro se usa en más módulos, moverlo a `src/common/`.
 */
export const decimalTransformer: ValueTransformer = {
  to: (value?: number | null) => value,
  from: (value?: string | number | null) =>
    value === null || value === undefined ? value : Number(value),
};
