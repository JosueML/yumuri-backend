import { ConflictException } from '@nestjs/common';
import {
  BaseDePrueba,
  configuracionDePrueba,
  crearBaseDePrueba,
  fijarHoy,
  solicitud,
} from '../testing/base-de-prueba';
import { ReservacionesService } from './reservaciones.service';

/** Respuesta de un ConflictException lanzado por el servicio. */
async function conflicto(promesa: Promise<unknown>) {
  const error: unknown = await promesa.then(
    () => {
      throw new Error('Se esperaba un 409');
    },
    (e: unknown) => e,
  );
  expect(error).toBeInstanceOf(ConflictException);
  return (error as ConflictException).getResponse() as Record<string, unknown>;
}

describe('RESERVAS_COINCIDENCIAS (base de datos en memoria)', () => {
  let db: BaseDePrueba;

  afterEach(async () => {
    await db?.cerrar();
    jest.useRealTimers();
  });

  const preparar = async (modo?: string) => {
    fijarHoy('2027-01-01');
    db = await crearBaseDePrueba(modo ? { RESERVAS_COINCIDENCIAS: modo } : {});
  };
  const crear = (inicio: string, fin: string, nombre = 'Iglesia de prueba') =>
    db.reservaciones.create(solicitud(inicio, fin, { nombreIglesia: nombre }));
  /** Crea una reserva y la aprueba (estado A). */
  const aprobada = async (inicio: string, fin: string) => {
    const r = await crear(inicio, fin, 'Iglesia Aprobada');
    await db.reservaciones.aprobar(r.id, {});
    return r;
  };

  describe('permitir (por defecto)', () => {
    beforeEach(() => preparar());

    it('acepta solicitudes que coinciden con aprobadas y pendientes', async () => {
      await aprobada('2027-03-10', '2027-03-15');
      await crear('2027-03-12', '2027-03-14');
      await expect(crear('2027-03-11', '2027-03-13')).resolves.toMatchObject({
        estado: 'P',
      });
    });

    it('acepta mover las fechas de una pendiente sobre una aprobada', async () => {
      await aprobada('2027-03-10', '2027-03-15');
      const p = await crear('2027-04-01', '2027-04-03');
      await expect(
        db.reservaciones.update(p.id, {
          fechaInicio: '2027-03-12',
          fechaFin: '2027-03-14',
        }),
      ).resolves.toMatchObject({ fechaInicio: '2027-03-12' });
    });

    it('la exclusividad de las aprobadas sigue activa al aprobar', async () => {
      await aprobada('2027-03-10', '2027-03-15');
      const p = await crear('2027-03-12', '2027-03-14');
      await conflicto(db.reservaciones.aprobar(p.id, {}));
    });
  });

  describe('bloquear_aprobadas', () => {
    beforeEach(() => preparar('bloquear_aprobadas'));

    it('rechaza con 409 una solicitud que coincide con una aprobada', async () => {
      const a = await aprobada('2027-03-10', '2027-03-15');
      const respuesta = await conflicto(crear('2027-03-14', '2027-03-16'));
      expect(respuesta.regla).toBe('bloquear_aprobadas');
      // El personal ve qué reserva bloquea.
      expect(respuesta.reservasCoincidentes).toEqual([
        expect.objectContaining({ id: a.id, estado: 'A' }),
      ]);
    });

    it('también rechaza si la reserva está finalizada', async () => {
      fijarHoy('2027-03-01');
      const a = await aprobada('2027-03-01', '2027-03-05');
      await db.reservaciones.finalizar(a.id);
      await conflicto(crear('2027-03-01', '2027-03-03'));
    });

    it('acepta solicitudes que solo coinciden con pendientes', async () => {
      await crear('2027-03-10', '2027-03-15');
      await expect(crear('2027-03-10', '2027-03-15')).resolves.toBeDefined();
    });

    it('respeta el intervalo [inicio, fin): entrar el día que otra sale no coincide', async () => {
      await aprobada('2027-03-10', '2027-03-15');
      await expect(crear('2027-03-15', '2027-03-17')).resolves.toBeDefined();
      await expect(crear('2027-03-08', '2027-03-10')).resolves.toBeDefined();
    });

    it('no cuenta las rechazadas ni las canceladas', async () => {
      const a = await aprobada('2027-03-10', '2027-03-15');
      await db.reservaciones.cancelar(a.id, 'Ya no vienen');
      await expect(crear('2027-03-10', '2027-03-15')).resolves.toBeDefined();
    });

    it('rechaza mover las fechas de una pendiente sobre una aprobada', async () => {
      await aprobada('2027-03-10', '2027-03-15');
      const p = await crear('2027-04-01', '2027-04-03');
      await conflicto(
        db.reservaciones.update(p.id, {
          fechaInicio: '2027-03-14',
          fechaFin: '2027-03-16',
        }),
      );
      await expect(
        db.reservaciones.update(p.id, { fechaFin: '2027-04-05' }),
      ).resolves.toMatchObject({ fechaFin: '2027-04-05' });
    });

    it('editar otros datos no vuelve a comprobar las fechas', async () => {
      // Una pendiente que ya coincidía antes de activar el modo (creada con
      // "permitir" sobre la misma base) se puede seguir editando.
      const permisivo = new ReservacionesService(
        db.dataSource,
        db.historial,
        configuracionDePrueba(),
      );
      await aprobada('2027-03-10', '2027-03-15');
      const p = await permisivo.create(solicitud('2027-03-12', '2027-03-14'));
      await expect(
        db.reservaciones.update(p.id, { observaciones: 'Nota' }),
      ).resolves.toMatchObject({ observaciones: 'Nota' });
    });
  });

  describe('bloquear_todas', () => {
    beforeEach(() => preparar('bloquear_todas'));

    it('rechaza una solicitud que coincide con una pendiente', async () => {
      const p = await crear('2027-03-10', '2027-03-15', 'Iglesia Pendiente');
      const respuesta = await conflicto(crear('2027-03-12', '2027-03-13'));
      expect(respuesta.regla).toBe('bloquear_todas');
      expect(respuesta.reservasCoincidentes).toEqual([
        expect.objectContaining({ id: p.id, estado: 'P' }),
      ]);
    });

    it('rechaza una solicitud que coincide con una aprobada', async () => {
      await aprobada('2027-03-10', '2027-03-15');
      await conflicto(crear('2027-03-09', '2027-03-11'));
    });

    it('respeta el intervalo [inicio, fin)', async () => {
      await crear('2027-03-10', '2027-03-15');
      await expect(crear('2027-03-15', '2027-03-16')).resolves.toBeDefined();
      await expect(crear('2027-03-09', '2027-03-10')).resolves.toBeDefined();
    });

    it('no cuenta las rechazadas', async () => {
      const p = await crear('2027-03-10', '2027-03-15');
      await db.reservaciones.rechazar(p.id, 'Sin cupo');
      await expect(crear('2027-03-10', '2027-03-15')).resolves.toBeDefined();
    });

    it('rechaza mover las fechas sobre otra pendiente, pero no choca consigo misma', async () => {
      await crear('2027-03-10', '2027-03-15');
      const p = await crear('2027-04-01', '2027-04-05');
      await conflicto(
        db.reservaciones.update(p.id, {
          fechaInicio: '2027-03-14',
          fechaFin: '2027-03-16',
        }),
      );
      await expect(
        db.reservaciones.update(p.id, {
          fechaInicio: '2027-04-02',
          fechaFin: '2027-04-06',
        }),
      ).resolves.toMatchObject({ fechaInicio: '2027-04-02' });
    });

    it('también se aplica al cambiar las fechas de una aprobada', async () => {
      await crear('2027-03-10', '2027-03-15');
      const a = await aprobada('2027-04-01', '2027-04-05');
      await conflicto(
        db.reservaciones.update(a.id, {
          fechaInicio: '2027-03-14',
          fechaFin: '2027-03-16',
        }),
      );
    });

    it('en una petición pública el 409 no revela datos de otras reservas', async () => {
      await crear('2027-03-10', '2027-03-15', 'Iglesia Secreta');
      const respuesta = await conflicto(
        db.reservaciones.create(solicitud('2027-03-12', '2027-03-13'), {
          publico: true,
        }),
      );
      expect(respuesta).not.toHaveProperty('reservasCoincidentes');
      expect(JSON.stringify(respuesta)).not.toMatch(/Secreta|reserva \d/);
    });
  });
});
