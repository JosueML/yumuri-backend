import { NotFoundException } from '@nestjs/common';
import {
  BaseDePrueba,
  crearBaseDePrueba,
  fijarHoy,
  solicitud,
} from '../testing/base-de-prueba';

describe('HabitacionesService (base de datos en memoria)', () => {
  let db: BaseDePrueba;

  beforeEach(async () => {
    fijarHoy('2027-01-01');
    db = await crearBaseDePrueba();
  });

  afterEach(async () => {
    await db.cerrar();
    jest.useRealTimers();
  });

  const nueva = () =>
    db.habitaciones.create({
      nombre: 'Cabaña',
      capacidadMax: 10,
      precioActual: 20,
    });

  it('crea con valores por defecto', async () => {
    await expect(nueva()).resolves.toMatchObject({
      aireAcondicionado: false,
      activo: true,
      precioActual: 20,
    });
  });

  it('actualiza solo los campos enviados', async () => {
    const h = await nueva();
    await expect(
      db.habitaciones.update(h.id, { descripcion: 'Junto al lago' }),
    ).resolves.toMatchObject({
      nombre: 'Cabaña',
      capacidadMax: 10,
      descripcion: 'Junto al lago',
    });
  });

  it('cambiar condiciones sin cambiar precio no toca las reservas', async () => {
    const h = await nueva();
    const r = await db.reservaciones.create(
      solicitud('2027-02-10', '2027-02-12', { habitacionesIds: [h.id] }),
    );
    await db.habitaciones.update(h.id, {
      nombre: 'Cabaña Grande',
      capacidadMax: 15,
    });
    const reserva = await db.reservaciones.findOne(r.id);
    expect(reserva.habitaciones[0]).toMatchObject({
      nombre: 'Cabaña',
      capacidadMax: 10,
    });
  });

  describe('remove (borrado lógico)', () => {
    it('responde 404 si no existe', async () => {
      await expect(db.habitaciones.remove(99)).rejects.toThrow(
        NotFoundException,
      );
    });

    it('elimina una habitación sin reservas abiertas', async () => {
      const h = await nueva();
      await expect(db.habitaciones.remove(h.id)).resolves.toEqual({
        deleted: true,
      });
      await expect(db.habitaciones.findOne(h.id)).rejects.toThrow(
        NotFoundException,
      );
    });

    it('responde 409 si está en una reserva abierta', async () => {
      const h = await nueva();
      await db.reservaciones.create(
        solicitud('2027-02-10', '2027-02-12', { habitacionesIds: [h.id] }),
      );
      await expect(db.habitaciones.remove(h.id)).rejects.toThrow('está en uso');
    });

    it('no cuenta reservas rechazadas o canceladas', async () => {
      const h = await nueva();
      const r = await db.reservaciones.create(
        solicitud('2027-02-10', '2027-02-12', { habitacionesIds: [h.id] }),
      );
      await db.reservaciones.rechazar(r.id, 'Sin cupo');
      await expect(db.habitaciones.remove(h.id)).resolves.toEqual({
        deleted: true,
      });
    });
  });
});
