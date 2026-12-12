import { ConfigService } from '@nestjs/config';
import { conContexto } from '../historial/contexto';
import {
  BaseDePrueba,
  crearBaseDePrueba,
  fijarHoy,
  solicitud,
} from '../testing/base-de-prueba';
import { Reservacione } from './entities/reservacione.entity';
import { FinalizacionAutomaticaService } from './finalizacion-automatica.service';
import { MOTIVO_FINALIZACION_AUTOMATICA } from './reservaciones.service';

describe('Finalización automática de reservas (base de datos en memoria)', () => {
  let db: BaseDePrueba;
  let ids: Record<string, number>;
  let servicios: FinalizacionAutomaticaService[];

  const servicio = (env: Record<string, string> = {}) => {
    const config = {
      get: (clave: string) => env[clave],
    } as unknown as ConfigService;
    const nuevo = new FinalizacionAutomaticaService(db.reservaciones, config);
    servicios.push(nuevo);
    return nuevo;
  };

  const estados = async () => {
    const reservas = await db.dataSource
      .getRepository(Reservacione)
      .find({ withDeleted: true });
    return Object.fromEntries(
      Object.entries(ids).map(([nombre, id]) => [
        nombre,
        reservas.find((r) => r.id === id)?.estado,
      ]),
    );
  };

  /** Registros del historial que pasaron la reserva a F. */
  const finalizacionesEnHistorial = async (id: number) =>
    (await db.historial.deReserva(id)).filter(
      (h) => h.cambios.estado?.despues === 'F',
    );

  beforeEach(async () => {
    servicios = [];
    fijarHoy('2027-01-01');
    db = await crearBaseDePrueba();
    const crear = async (inicio: string, fin: string) =>
      (await db.reservaciones.create(solicitud(inicio, fin))).id;

    ids = {
      finalizada: await crear('2027-01-01', '2027-01-02'),
      terminada: await crear('2027-01-02', '2027-01-05'),
      terminaHoy: await crear('2027-01-05', '2027-01-10'),
      empiezaHoy: await crear('2027-01-10', '2027-01-12'),
      futura: await crear('2027-02-01', '2027-02-03'),
      pendiente: await crear('2027-01-02', '2027-01-04'),
      rechazada: await crear('2027-01-02', '2027-01-04'),
      cancelada: await crear('2027-01-03', '2027-01-04'),
      eliminada: await crear('2027-01-03', '2027-01-04'),
    };
    for (const nombre of [
      'finalizada',
      'terminada',
      'terminaHoy',
      'empiezaHoy',
      'futura',
    ]) {
      await db.reservaciones.aprobar(ids[nombre], {});
    }
    await db.reservaciones.finalizar(ids.finalizada);
    await db.reservaciones.rechazar(ids.rechazada, 'Fechas ocupadas');
    await db.reservaciones.cancelar(ids.cancelada, 'Ya no viene');
    // Aprobada y eliminada (borrado lógico): no se toca.
    const repositorio = db.dataSource.getRepository(Reservacione);
    await repositorio.update(ids.eliminada, { estado: 'A' });
    await db.reservaciones.remove(ids.eliminada);

    // Pasa el tiempo: hoy es el día de salida de `terminaHoy`.
    fijarHoy('2027-01-10');
  });

  afterEach(async () => {
    for (const s of servicios) await s.beforeApplicationShutdown();
    await db.cerrar();
    jest.useRealTimers();
  });

  it('busca solo las aprobadas cuya estancia terminó (hoy ≥ fechaFin)', async () => {
    await expect(db.reservaciones.aprobadasTerminadas()).resolves.toEqual([
      ids.terminada,
      ids.terminaHoy,
    ]);
  });

  it('finaliza solo las aprobadas terminadas y no toca el resto', async () => {
    const resultado = await servicio().ejecutar();

    expect(resultado).toEqual({
      finalizadas: [ids.terminada, ids.terminaHoy],
      errores: [],
    });
    await expect(estados()).resolves.toEqual({
      finalizada: 'F',
      terminada: 'F',
      terminaHoy: 'F',
      empiezaHoy: 'A',
      futura: 'A',
      pendiente: 'P',
      rechazada: 'R',
      cancelada: 'C',
      eliminada: 'A',
    });
  });

  it('deja historial sin actor y con el motivo de la finalización automática', async () => {
    // Aunque se llame dentro de una petición, el cambio no es de esa persona.
    await conContexto({ actorId: 1, actorEmail: 'admin@x.local' }, () =>
      servicio().ejecutar(),
    );

    const [registro, ...otros] = await finalizacionesEnHistorial(ids.terminada);
    expect(otros).toHaveLength(0);
    expect(registro).toMatchObject({
      entidad: 'reservacion',
      entidadId: ids.terminada,
      accion: 'actualizar',
      motivo: MOTIVO_FINALIZACION_AUTOMATICA,
      cambios: { estado: { antes: 'A', despues: 'F' } },
    });
    expect(registro.actorId ?? null).toBeNull();
    expect(registro.actorEmail ?? null).toBeNull();
    // La finalización manual sigue igual.
    const [manual] = await finalizacionesEnHistorial(ids.finalizada);
    expect(manual.motivo).toBe('Reserva: finalizar');
    // El motivo del estado queda vacío, como al finalizar a mano.
    await expect(
      db.reservaciones.findOne(ids.terminada),
    ).resolves.toMatchObject({ estado: 'F', motivoEstado: null });
  });

  it('reutiliza la ejecución en curso si se solapan en la misma instancia', async () => {
    const s = servicio();
    const [r1, r2] = await Promise.all([s.ejecutar(), s.ejecutar()]);
    expect(r2).toBe(r1);
    for (const id of [ids.terminada, ids.terminaHoy]) {
      await expect(finalizacionesEnHistorial(id)).resolves.toHaveLength(1);
    }
    // Una pasada posterior ya no encuentra nada.
    await expect(s.ejecutar()).resolves.toEqual({
      finalizadas: [],
      errores: [],
    });
  });

  it('no finaliza dos veces si otra instancia se adelanta', async () => {
    // La otra instancia leyó la lista antes de que esta finalizara las reservas.
    const pendientes = await db.reservaciones.aprobadasTerminadas();
    await servicio().ejecutar();
    jest
      .spyOn(db.reservaciones, 'aprobadasTerminadas')
      .mockResolvedValue(pendientes);

    await expect(servicio().ejecutar()).resolves.toEqual({
      finalizadas: [],
      errores: [],
    });
    for (const id of [ids.terminada, ids.terminaHoy]) {
      await expect(finalizacionesEnHistorial(id)).resolves.toHaveLength(1);
    }
  });

  it('no finaliza una reserva que dejó de estar aprobada', async () => {
    await db.reservaciones.finalizar(ids.terminada);
    await expect(
      db.reservaciones.finalizarAutomaticamente(ids.terminada),
    ).resolves.toBe(false);
    await expect(
      db.reservaciones.finalizarAutomaticamente(ids.empiezaHoy),
    ).resolves.toBe(false);
    await expect(db.reservaciones.finalizarAutomaticamente(9999)).resolves.toBe(
      false,
    );
    await expect(finalizacionesEnHistorial(ids.terminada)).resolves.toEqual([
      expect.objectContaining({ motivo: 'Reserva: finalizar' }),
    ]);
  });

  it('si una reserva falla, lo registra y sigue con las demás', async () => {
    // Falla la primera (la de id menor); las demás usan la implementación real.
    jest
      .spyOn(db.reservaciones, 'finalizarAutomaticamente')
      .mockRejectedValueOnce(new Error('fallo simulado'));
    const s = servicio();
    const log = jest
      .spyOn(
        (s as unknown as { logger: { error: () => void } }).logger,
        'error',
      )
      .mockImplementation(() => undefined);

    await expect(s.ejecutar()).resolves.toEqual({
      finalizadas: [ids.terminaHoy],
      errores: [ids.terminada],
    });
    expect(log).toHaveBeenCalledWith(
      expect.stringContaining(`reserva ${ids.terminada}: fallo simulado`),
      expect.any(String),
    );
    await expect(estados()).resolves.toMatchObject({
      terminada: 'A',
      terminaHoy: 'F',
    });
  });

  describe('FINALIZAR_RESERVAS_AUTOMATICO', () => {
    it('por defecto se ejecuta al arrancar', async () => {
      await servicio().onApplicationBootstrap();
      await expect(estados()).resolves.toMatchObject({
        terminada: 'F',
        terminaHoy: 'F',
      });
    });

    it('con false no hace nada', async () => {
      const s = servicio({ FINALIZAR_RESERVAS_AUTOMATICO: 'false' });
      expect(s.activa).toBe(false);
      await s.onApplicationBootstrap();
      await expect(estados()).resolves.toMatchObject({
        terminada: 'A',
        terminaHoy: 'A',
      });
    });

    it('un valor inválido impide arrancar', async () => {
      await expect(
        servicio({
          FINALIZAR_RESERVAS_AUTOMATICO: 'quizas',
        }).onApplicationBootstrap(),
      ).rejects.toThrow('FINALIZAR_RESERVAS_AUTOMATICO');
    });
  });
});
