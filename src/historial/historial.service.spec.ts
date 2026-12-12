import { Repository } from 'typeorm';
import { BaseDePrueba, crearBaseDePrueba } from '../testing/base-de-prueba';
import { conContexto } from './contexto';
import { CambiosHistorial, HistorialCambio } from './historial-cambio.entity';
import { HistorialService } from './historial.service';

describe('HistorialService (base de datos en memoria)', () => {
  let db: BaseDePrueba;
  let historial: HistorialService;
  let repo: Repository<HistorialCambio>;

  beforeEach(async () => {
    db = await crearBaseDePrueba();
    historial = db.historial;
    repo = db.dataSource.getRepository(HistorialCambio);
  });

  afterEach(() => db.cerrar());

  /** Inserta un registro a mano (sin pasar por el subscriber). */
  const registro = (
    entidad: string,
    entidadId: number,
    extra: Partial<HistorialCambio> = {},
  ) =>
    repo.save(
      repo.create({
        entidad,
        entidadId,
        accion: 'actualizar',
        cambios: {},
        ...extra,
      }),
    );

  /** Cambia la fecha de un registro ya guardado. */
  const fechar = (id: number, fecha: string) =>
    repo.update(id, { fecha: new Date(fecha) });

  describe('deEntidad', () => {
    it('solo devuelve los registros de esa entidad e id', async () => {
      const a = await registro('comida', 1);
      await registro('comida', 2);
      await registro('habitacion', 1);
      const b = await registro('comida', 1);

      const resultado = await historial.deEntidad('comida', 1);

      expect(resultado.map((r) => r.id)).toEqual([b.id, a.id]);
      expect(
        resultado.every((r) => r.entidad === 'comida' && r.entidadId === 1),
      ).toBe(true);
    });

    it('ordena por fecha descendente aunque el id sea menor', async () => {
      const reciente = await registro('comida', 1);
      const antiguo = await registro('comida', 1);
      await fechar(reciente.id, '2030-06-01T10:00:00Z');
      await fechar(antiguo.id, '2020-01-01T10:00:00Z');

      const resultado = await historial.deEntidad('comida', 1);

      expect(resultado.map((r) => r.id)).toEqual([reciente.id, antiguo.id]);
    });

    it('devuelve una lista vacía si la entidad no tiene cambios', async () => {
      await expect(historial.deEntidad('comida', 999)).resolves.toEqual([]);
    });
  });

  describe('deReserva', () => {
    it('incluye la reserva y sus líneas, pero no otras reservas', async () => {
      const reserva = await registro('reservacion', 7, { reservacionId: 7 });
      const linea = await registro('reserva_comida', 30, { reservacionId: 7 });
      await registro('reservacion', 8, { reservacionId: 8 });
      await registro('comida', 7);

      const resultado = await historial.deReserva(7);

      expect(resultado.map((r) => r.id)).toEqual([linea.id, reserva.id]);
    });

    it('recoge los cambios reales al crear una reserva', async () => {
      const reserva = await db.reservaciones.create({
        nombreIglesia: 'Iglesia de prueba',
        nombreContacto: 'Ana',
        telefonoContacto: '555-0000',
        fechaInicio: '2035-03-01',
        fechaFin: '2035-03-03',
        cantPersonas: 80,
      });

      const resultado = await historial.deReserva(reserva.id);

      expect(resultado.length).toBeGreaterThan(0);
      expect(resultado.every((r) => r.reservacionId === reserva.id)).toBe(true);
      expect(resultado).toContainEqual(
        expect.objectContaining({ entidad: 'reservacion', accion: 'crear' }),
      );
    });
  });

  describe('recientes', () => {
    it('sin filtros devuelve los últimos 100, del más reciente al más antiguo', async () => {
      const guardados = await repo.save(
        Array.from({ length: 105 }, (_, i) =>
          repo.create({
            entidad: i % 2 ? 'comida' : 'habitacion',
            entidadId: i,
            accion: 'crear',
            cambios: {},
          }),
        ),
      );

      const resultado = await historial.recientes();

      expect(resultado).toHaveLength(100);
      const idsEsperados = guardados
        .map((r) => r.id)
        .sort((a, b) => b - a)
        .slice(0, 100);
      expect(resultado.map((r) => r.id)).toEqual(idsEsperados);
    });

    it('respeta un límite propio', async () => {
      for (let i = 0; i < 5; i++) await registro('comida', i);
      await expect(historial.recientes(undefined, 3)).resolves.toHaveLength(3);
    });

    it('filtra por tipo de entidad', async () => {
      await registro('comida', 1);
      await registro('habitacion', 1);
      await registro('comida', 2);

      const resultado = await historial.recientes('comida');

      expect(resultado).toHaveLength(2);
      expect(resultado.every((r) => r.entidad === 'comida')).toBe(true);
    });

    it('aplica el límite después del filtro', async () => {
      for (let i = 0; i < 4; i++) await registro('habitacion', i);
      for (let i = 0; i < 4; i++) await registro('comida', i);

      const resultado = await historial.recientes('habitacion', 2);

      expect(resultado.map((r) => r.entidadId)).toEqual([3, 2]);
    });
  });

  describe('preciosDe', () => {
    it('devuelve solo los cambios de precioActual, en orden cronológico', async () => {
      const comida = await db.comidas.create({
        tipoMenu: 'D',
        nombre: 'Desayuno',
        precioActual: 3,
      });
      await conContexto(
        { actorId: 1, actorEmail: 'admin@test.local', motivo: 'Inflación' },
        () => db.comidas.update(comida.id, { precioActual: 4 }),
      );
      // Un cambio que no toca el precio no aparece.
      await db.comidas.update(comida.id, { nombre: 'Desayuno criollo' });
      await db.comidas.update(comida.id, { precioActual: 5 });

      const cambios = await historial.preciosDe('comida', comida.id);

      expect(cambios).toHaveLength(3);
      expect(cambios.map((c) => [c.precioAnterior, c.precioNuevo])).toEqual([
        [null, 3],
        [3, 4],
        [4, 5],
      ]);
      expect(cambios[1]).toMatchObject({
        actorEmail: 'admin@test.local',
        motivo: 'Inflación',
      });
    });

    it('no mezcla los precios de otra entidad con el mismo id', async () => {
      await registro('habitacion', 1, {
        cambios: { precioActual: { antes: 10, despues: 20 } },
      });

      await expect(historial.preciosDe('comida', 1)).resolves.toEqual([]);
    });
  });

  describe('registrarDecision', () => {
    const cambios: CambiosHistorial = {
      precioComida: { antes: 3, despues: 3 },
    };

    it('guarda la decisión con el actor, el motivo y la IP del contexto', async () => {
      await conContexto(
        {
          actorId: 5,
          actorEmail: 'staff@test.local',
          motivo: 'Se mantiene el precio',
          ip: '203.0.113.1',
        },
        () =>
          historial.registrarDecision(
            db.dataSource.manager,
            'reservacion',
            12,
            cambios,
          ),
      );

      const [guardado] = await historial.deEntidad('reservacion', 12);
      expect(guardado).toMatchObject({
        accion: 'decision_precio',
        reservacionId: 12,
        cambios,
        actorId: 5,
        actorEmail: 'staff@test.local',
        motivo: 'Se mantiene el precio',
        ip: '203.0.113.1',
      });
    });

    it('solo asocia la reserva cuando la entidad es una reserva', async () => {
      await historial.registrarDecision(
        db.dataSource.manager,
        'comida',
        3,
        cambios,
      );

      const [guardado] = await historial.deEntidad('comida', 3);
      expect(guardado.reservacionId).toBeNull();
      expect(guardado.ip).toBeNull();
    });
  });
});
