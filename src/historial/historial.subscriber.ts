import {
  EntityMetadata,
  EntitySubscriberInterface,
  EventSubscriber,
  InsertEvent,
  ObjectLiteral,
  RemoveEvent,
  SoftRemoveEvent,
  UpdateEvent,
} from 'typeorm';
import { ColumnMetadata } from 'typeorm/metadata/ColumnMetadata';
import { contextoActual } from './contexto';
import {
  AccionHistorial,
  CambiosHistorial,
  HistorialCambio,
} from './historial-cambio.entity';

/** Tablas cuyos cambios se registran (todas las de negocio). */
export const TABLAS_CON_HISTORIAL = new Set([
  'comida',
  'habitacion',
  'reservacion',
  'reserva_habitacion',
  'reserva_comida',
  'usuario',
]);

/** Campos que cambian solos y no aportan al historial. */
const CAMPOS_IGNORADOS = new Set([
  'fechaCreacion',
  'fechaModificacion',
  'fechaEliminacion',
]);
const CAMPOS_OCULTOS = new Set(['passwordHash']);

function normalizar(valor: unknown): unknown {
  if (valor instanceof Date) return valor.toISOString();
  if (valor && typeof valor === 'object' && 'id' in valor) {
    return valor.id;
  }
  return valor ?? null;
}

function valorDe(columna: ColumnMetadata, entidad?: ObjectLiteral): unknown {
  if (!entidad) return null;
  if (CAMPOS_OCULTOS.has(columna.propertyName)) return '[OCULTO]';
  return normalizar(columna.getEntityValue(entidad));
}

function columnasRelevantes(metadata: EntityMetadata): ColumnMetadata[] {
  return metadata.columns.filter(
    (columna) =>
      !CAMPOS_IGNORADOS.has(columna.propertyName) && !columna.isVirtual,
  );
}

/** Foto completa de la entidad: se usa al crear y al eliminar. */
function foto(
  metadata: EntityMetadata,
  entidad: ObjectLiteral | undefined,
  como: 'antes' | 'despues',
): CambiosHistorial {
  const cambios: CambiosHistorial = {};
  for (const columna of columnasRelevantes(metadata)) {
    const valor = valorDe(columna, entidad);
    cambios[columna.propertyName] =
      como === 'despues'
        ? { antes: null, despues: valor }
        : { antes: valor, despues: null };
  }
  return cambios;
}

/**
 * Registra en `historial_cambio` cada alta, modificación y baja de las
 * entidades de negocio, dentro de la misma transacción que el cambio. El
 * actor y el motivo salen del contexto de la petición (ver `contexto.ts`).
 *
 * Para que quede registrado, los cambios deben hacerse con `save`,
 * `softRemove` o `remove` del repositorio (no con `update`/`delete`, que no
 * informan de los valores anteriores).
 */
@EventSubscriber()
export class HistorialSubscriber implements EntitySubscriberInterface {
  async afterInsert(event: InsertEvent<ObjectLiteral>): Promise<void> {
    await this.registrar(
      event.metadata,
      event.manager,
      'crear',
      event.entity,
      foto(event.metadata, event.entity, 'despues'),
    );
  }

  async afterUpdate(event: UpdateEvent<ObjectLiteral>): Promise<void> {
    if (!event.entity || !event.databaseEntity) return;
    const cambios: CambiosHistorial = {};
    for (const columna of event.updatedColumns) {
      if (CAMPOS_IGNORADOS.has(columna.propertyName)) continue;
      const antes = valorDe(columna, event.databaseEntity);
      const despues = valorDe(columna, event.entity);
      if (JSON.stringify(antes) !== JSON.stringify(despues)) {
        cambios[columna.propertyName] = { antes, despues };
      }
    }
    if (Object.keys(cambios).length === 0) return;
    await this.registrar(
      event.metadata,
      event.manager,
      'actualizar',
      event.databaseEntity,
      cambios,
    );
  }

  async afterSoftRemove(event: SoftRemoveEvent<ObjectLiteral>): Promise<void> {
    const entidad = event.databaseEntity ?? event.entity;
    await this.registrar(
      event.metadata,
      event.manager,
      'eliminar',
      entidad,
      foto(event.metadata, entidad, 'antes'),
      event.entityId,
    );
  }

  async afterRemove(event: RemoveEvent<ObjectLiteral>): Promise<void> {
    const entidad = event.databaseEntity ?? event.entity;
    await this.registrar(
      event.metadata,
      event.manager,
      'eliminar',
      entidad,
      foto(event.metadata, entidad, 'antes'),
      event.entityId,
    );
  }

  private async registrar(
    metadata: EntityMetadata,
    manager: InsertEvent<ObjectLiteral>['manager'],
    accion: AccionHistorial,
    entidad: ObjectLiteral | undefined,
    cambios: CambiosHistorial,
    idConocido?: unknown,
  ): Promise<void> {
    if (!TABLAS_CON_HISTORIAL.has(metadata.tableName)) return;
    const entidadId = Number(entidad?.id ?? idConocido);
    if (!Number.isFinite(entidadId)) return;
    const reservacionId =
      metadata.tableName === 'reservacion'
        ? entidadId
        : Number(entidad?.reservacionId) || null;
    const { actorId, actorEmail, motivo, ip } = contextoActual();
    const repositorio = manager.getRepository(HistorialCambio);
    await repositorio.save(
      repositorio.create({
        entidad: metadata.tableName,
        entidadId,
        reservacionId,
        accion,
        cambios,
        actorId,
        actorEmail,
        motivo,
        ip: ip ?? null,
      }),
    );
  }
}
