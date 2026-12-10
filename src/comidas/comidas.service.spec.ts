import { NotFoundException } from '@nestjs/common';
import { Comida } from './entities/comida.entity';
import {
  BaseDePrueba,
  crearBaseDePrueba,
  fijarHoy,
  solicitud,
} from '../testing/base-de-prueba';

describe('ComidasService (base de datos en memoria)', () => {
  let db: BaseDePrueba;

  beforeEach(async () => {
    fijarHoy('2027-01-01');
    db = await crearBaseDePrueba();
  });

  afterEach(async () => {
    await db.cerrar();
    jest.useRealTimers();
  });

  const nueva = (tipoMenu: Comida['tipoMenu'], nombre = 'Plato') =>
    db.comidas.create({ tipoMenu, nombre, precioActual: 4 });

  const enReserva = (comida: Comida, fin = '2027-02-12') =>
    db.reservaciones.create(
      solicitud('2027-02-10', fin, {
        comidasAsignadas: [
          {
            fecha: '2027-02-10',
            tipoMenu: comida.tipoMenu,
            ordenDia: 1,
            comidaId: comida.id,
          },
        ],
      }),
    );

  describe('create', () => {
    it('numera los ítems por tipo de menú', async () => {
      expect((await nueva('D')).numeroItem).toBe(1);
      expect((await nueva('D')).numeroItem).toBe(2);
      expect((await nueva('M')).numeroItem).toBe(1);
    });

    it('no reutiliza el número de un ítem eliminado', async () => {
      const d1 = await nueva('D');
      await db.comidas.remove(d1.id);
      expect((await nueva('D')).numeroItem).toBe(2);
    });
  });

  describe('update', () => {
    it('rechaza que se envíe numeroItem', async () => {
      const d = await nueva('D');
      await expect(db.comidas.update(d.id, { numeroItem: 9 })).rejects.toThrow(
        'automáticamente',
      );
    });

    it('cambia el tipo y renumera si no está en reservas abiertas', async () => {
      await nueva('M');
      const d = await nueva('D');
      await expect(
        db.comidas.update(d.id, { tipoMenu: 'M' }),
      ).resolves.toMatchObject({ tipoMenu: 'M', numeroItem: 2 });
    });

    it('no cambia el tipo si está en el plan de una reserva abierta', async () => {
      const d = await nueva('D');
      await enReserva(d);
      await expect(db.comidas.update(d.id, { tipoMenu: 'C' })).rejects.toThrow(
        'No se puede cambiar el tipo de menú',
      );
    });

    it('sí cambia el tipo si solo está en reservas pasadas, que conservan el original', async () => {
      const d = await nueva('D', 'Desayuno');
      const reserva = await enReserva(d);
      fijarHoy('2027-03-01');

      await db.comidas.update(d.id, { tipoMenu: 'C', nombre: 'Cena' });
      const pasada = await db.reservaciones.findOne(reserva.id);
      expect(pasada.comidas[0]).toMatchObject({
        tipoMenu: 'D',
        nombre: 'Desayuno',
        numeroItem: 1,
      });
    });

    it('devuelve 404 si no existe', async () => {
      await expect(db.comidas.update(99, { nombre: 'x' })).rejects.toThrow(
        NotFoundException,
      );
    });
  });

  describe('remove (borrado lógico)', () => {
    it('elimina una comida sin reservas abiertas y desaparece del catálogo', async () => {
      const d = await nueva('D');
      await expect(db.comidas.remove(d.id)).resolves.toEqual({ deleted: true });
      await expect(db.comidas.findAll()).resolves.toEqual([]);
      const historial = await db.historial.deEntidad('comida', d.id);
      expect(historial[0].accion).toBe('eliminar');
    });

    it('responde 409 si está en una reserva abierta', async () => {
      const d = await nueva('D');
      const reserva = await enReserva(d);
      await expect(db.comidas.remove(d.id)).rejects.toThrow(
        `la reserva ${reserva.id}`,
      );
    });

    it('se puede eliminar si solo está en reservas pasadas, que la conservan', async () => {
      const d = await nueva('D', 'Desayuno');
      const reserva = await enReserva(d);
      fijarHoy('2027-03-01');

      await db.comidas.remove(d.id);
      const pasada = await db.reservaciones.findOne(reserva.id);
      expect(pasada.comidas[0]).toMatchObject({
        nombre: 'Desayuno',
        precioPersona: 4,
      });
    });

    it('responde 404 si no existe', async () => {
      await expect(db.comidas.remove(99)).rejects.toThrow(NotFoundException);
    });
  });
});
