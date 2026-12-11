import { AsyncLocalStorage } from 'node:async_hooks';

/** Quién hace el cambio y por qué; lo leen los registros del historial. */
export interface ContextoCambio {
  actorId?: number;
  actorEmail?: string;
  motivo?: string;
  /** IP de origen, para peticiones sin usuario (p. ej. solicitudes públicas). */
  ip?: string;
}

const almacen = new AsyncLocalStorage<ContextoCambio>();

export function contextoActual(): ContextoCambio {
  return almacen.getStore() ?? {};
}

/** Ejecuta `fn` con el contexto dado (se hereda en todo el código asíncrono). */
export function conContexto<T>(contexto: ContextoCambio, fn: () => T): T {
  return almacen.run(contexto, fn);
}

/** Ejecuta `fn` conservando el actor actual y añadiendo un motivo a los cambios. */
export function conMotivo<T>(motivo: string, fn: () => T): T {
  return almacen.run({ ...contextoActual(), motivo }, fn);
}
