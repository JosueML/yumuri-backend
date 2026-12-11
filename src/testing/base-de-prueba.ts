import { ConfigService } from '@nestjs/config';
import { DataSource } from 'typeorm';
import { ComidasService } from '../comidas/comidas.service';
import { ConfiguracionCampamentoService } from '../config/configuracion-campamento.service';
import { HabitacionesService } from '../habitaciones/habitaciones.service';
import { ENTITIES, SUBSCRIBERS } from '../database/entities';
import { HistorialCambio } from '../historial/historial-cambio.entity';
import { HistorialService } from '../historial/historial.service';
import { PreciosReservaService } from '../reservaciones/precios-reserva.service';
import { ReservacionesService } from '../reservaciones/reservaciones.service';

/**
 * Configuración del campamento para las pruebas. `config` imita lo que cargaría
 * ConfigService: variables de entorno (p. ej. `RESERVAS_COINCIDENCIAS`) y la
 * sección `campamento` de config.yaml. No lee el entorno real del proceso.
 */
export function configuracionDePrueba(
  config: Record<string, unknown> = {},
): ConfiguracionCampamentoService {
  const valores = new Map(Object.entries(config));
  return new ConfiguracionCampamentoService({
    get: (clave: string) => valores.get(clave),
  } as unknown as ConfigService);
}

/**
 * Base SQLite en memoria con el esquema real y los servicios conectados, para
 * probar las reglas de negocio contra una base de datos de verdad.
 */
export async function crearBaseDePrueba(config: Record<string, unknown> = {}) {
  const dataSource = new DataSource({
    type: 'sqljs',
    entities: ENTITIES,
    subscribers: SUBSCRIBERS,
    synchronize: true,
    logging: false,
  });
  await dataSource.initialize();

  const historial = new HistorialService(
    dataSource.getRepository(HistorialCambio),
  );
  const precios = new PreciosReservaService(historial);
  const configuracion = configuracionDePrueba(config);

  return {
    dataSource,
    historial,
    precios,
    configuracion,
    reservaciones: new ReservacionesService(
      dataSource,
      historial,
      configuracion,
    ),
    comidas: new ComidasService(dataSource, precios, historial),
    habitaciones: new HabitacionesService(dataSource, precios, historial),
    cerrar: () => dataSource.destroy(),
  };
}

export type BaseDePrueba = Awaited<ReturnType<typeof crearBaseDePrueba>>;

/** Fija la fecha de "hoy" sin congelar los temporizadores. */
export function fijarHoy(fecha: string): void {
  jest.useFakeTimers({
    now: new Date(`${fecha}T12:00:00`),
    doNotFake: [
      'nextTick',
      'setImmediate',
      'clearImmediate',
      'setTimeout',
      'clearTimeout',
      'setInterval',
      'clearInterval',
      'queueMicrotask',
    ],
  });
}

/** Datos mínimos de una solicitud de reserva. */
export function solicitud(
  fechaInicio: string,
  fechaFin: string,
  extra: Record<string, unknown> = {},
) {
  return {
    nombreIglesia: 'Iglesia de prueba',
    nombreContacto: 'Ana',
    telefonoContacto: '555-0000',
    fechaInicio,
    fechaFin,
    cantPersonas: 80,
    ...extra,
  };
}
