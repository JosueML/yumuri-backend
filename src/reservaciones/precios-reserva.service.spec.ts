import { ConflictException } from '@nestjs/common';
import { conContexto } from '../historial/contexto';
import {
  BaseDePrueba,
  crearBaseDePrueba,
  fijarHoy,
  solicitud,
} from '../testing/base-de-prueba';

/**
 * Cambios de precio frente a las reservas: las pasadas no cambian nunca; para
 * cada actual o futura se decide si toma el precio nuevo o mantiene el anterior.
 */
describe('Cambios de precio y reservas (base de datos en memoria)', () => {
  let db: BaseDePrueba;
  let cabana: number;
  let desayuno: number;

  beforeEach(async () => {
    fijarHoy('2027-01-10');
    db = await crearBaseDePrueba();
    cabana = (
      await db.habitaciones.create({
        nombre: 'Cabaña',
        capacidadMax: 10,
        precioActual: 20,
      })
    ).id;
    desayuno = (
      await db.comidas.create({
        tipoMenu: 'D',
        nombre: 'Desayuno',
        precioActual: 3,
      })
    ).id;
  });

  afterEach(async () => {
    await db.cerrar();
    jest.useRealTimers();
  });

  /** Crea una reserva (con fechas futuras) y luego le pone las fechas indicadas. */
  async function reserva(
    inicio: string,
    fin: string,
    estado: 'P' | 'A' | 'R' | 'C' | 'F' = 'P',
  ) {
    const r = await db.reservaciones.create(
      solicitud('2027-03-01', '2027-03-03', {
        habitacionesIds: [cabana],
        comidasAsignadas: [
          {
            fecha: '2027-03-01',
            tipoMenu: 'D',
            ordenDia: 1,
            comidaId: desayuno,
          },
        ],
      }),
    );
    await db.dataSource.query(
      `UPDATE reservacion SET fechaInicio = ?, fechaFin = ?, estado = ? WHERE id = ?`,
      [inicio, fin, estado, r.id],
    );
    await db.dataSource.query(
      `UPDATE reserva_comida SET fecha = ? WHERE reservacionId = ?`,
      [inicio, r.id],
    );
    return r.id;
  }

  const precioCabana = async (id: number) =>
    (await db.reservaciones.findOne(id)).habitaciones[0].precioNoche;

  it('solo afecta a reservas pendientes o aprobadas que no han terminado', async () => {
    const pasada = await reserva('2027-01-01', '2027-01-05', 'F');
    const terminoSinFinalizar = await reserva('2027-01-05', '2027-01-09', 'A');
    const enCurso = await reserva('2027-01-09', '2027-01-12', 'A');
    const salidaHoy = await reserva('2027-01-08', '2027-01-10', 'A');
    const futura = await reserva('2027-02-01', '2027-02-03', 'P');
    await reserva('2027-02-05', '2027-02-07', 'R');
    await reserva('2027-02-08', '2027-02-09', 'C');

    const afectadas = await db.habitaciones.reservasAfectadas(cabana, 25);
    expect(afectadas.map((a) => a.reservacionId)).toEqual([
      enCurso,
      salidaHoy,
      futura,
    ]);
    expect(afectadas[0]).toMatchObject({
      preciosEnReserva: [20],
      precioNuevo: 25,
    });

    await db.habitaciones.update(cabana, {
      precioActual: 25,
      aplicarPrecioATodas: 'nuevo',
    });
    expect(await precioCabana(pasada)).toBe(20);
    expect(await precioCabana(terminoSinFinalizar)).toBe(20);
    expect(await precioCabana(enCurso)).toBe(25);
  });

  it('exige una decisión para cada reserva afectada y no guarda nada si falta alguna', async () => {
    const r1 = await reserva('2027-02-01', '2027-02-03');
    const r2 = await reserva('2027-02-10', '2027-02-12');

    const error = await db.habitaciones
      .update(cabana, {
        precioActual: 25,
        decisionesPrecio: [{ reservacionId: r1, precio: 'nuevo' }],
      })
      .catch((e: ConflictException) => e);

    expect(error).toBeInstanceOf(ConflictException);
    expect((error as ConflictException).getResponse()).toMatchObject({
      reservasSinDecision: [expect.objectContaining({ reservacionId: r2 })],
    });
    expect((await db.habitaciones.findOne(cabana)).precioActual).toBe(20);
    expect(await precioCabana(r1)).toBe(20);
  });

  it('aplica una decisión distinta a cada reserva', async () => {
    const mantiene = await reserva('2027-02-01', '2027-02-03');
    const actualiza = await reserva('2027-02-10', '2027-02-12');

    await db.habitaciones.update(cabana, {
      precioActual: 25,
      decisionesPrecio: [
        { reservacionId: mantiene, precio: 'anterior' },
        { reservacionId: actualiza, precio: 'nuevo' },
      ],
    });

    expect(await precioCabana(mantiene)).toBe(20);
    expect(await precioCabana(actualiza)).toBe(25);
  });

  it('aplicarPrecioATodas cubre las que no tienen decisión propia', async () => {
    const r1 = await reserva('2027-02-01', '2027-02-03');
    const r2 = await reserva('2027-02-10', '2027-02-12');

    await db.comidas.update(desayuno, {
      precioActual: 4,
      decisionesPrecio: [{ reservacionId: r1, precio: 'anterior' }],
      aplicarPrecioATodas: 'nuevo',
    });

    const comida = async (id: number) =>
      (await db.reservaciones.findOne(id)).comidas[0];
    expect((await comida(r1)).precioPersona).toBe(3);
    expect((await comida(r2)).precioPersona).toBe(4);
  });

  it('rechaza decisiones para reservas no afectadas, o sin cambio de precio', async () => {
    const pasada = await reserva('2027-01-01', '2027-01-05', 'F');
    await expect(
      db.habitaciones.update(cabana, {
        precioActual: 25,
        decisionesPrecio: [{ reservacionId: pasada, precio: 'nuevo' }],
      }),
    ).rejects.toThrow('no está afectada');

    await expect(
      db.habitaciones.update(cabana, {
        nombre: 'X',
        aplicarPrecioATodas: 'nuevo',
      }),
    ).rejects.toThrow('solo se usan cuando cambia precioActual');
  });

  it('sin reservas afectadas el precio cambia sin pedir decisiones', async () => {
    await reserva('2027-01-01', '2027-01-05', 'F');
    await expect(
      db.habitaciones.update(cabana, { precioActual: 30 }),
    ).resolves.toMatchObject({
      precioActual: 30,
    });
  });

  it('una reserva que ya tiene el precio nuevo no se considera afectada', async () => {
    await reserva('2027-02-01', '2027-02-03');
    await db.habitaciones.update(cabana, {
      precioActual: 25,
      aplicarPrecioATodas: 'anterior',
    });
    // Volver al precio que ya tiene la reserva no la afecta.
    await expect(
      db.habitaciones.update(cabana, { precioActual: 20 }),
    ).resolves.toBeDefined();
  });

  it('deja todo en el historial: precio, decisiones y autor', async () => {
    const mantiene = await reserva('2027-02-01', '2027-02-03');
    const actualiza = await reserva('2027-02-10', '2027-02-12');

    await conContexto({ actorId: 1, actorEmail: 'admin@test.local' }, () =>
      db.habitaciones.update(cabana, {
        precioActual: 25,
        decisionesPrecio: [
          { reservacionId: mantiene, precio: 'anterior' },
          { reservacionId: actualiza, precio: 'nuevo' },
        ],
      }),
    );

    await expect(db.habitaciones.historialPrecios(cabana)).resolves.toEqual([
      expect.objectContaining({ precioAnterior: null, precioNuevo: 20 }),
      expect.objectContaining({
        precioAnterior: 20,
        precioNuevo: 25,
        actorEmail: 'admin@test.local',
      }),
    ]);

    const deMantiene = await db.reservaciones.historial(mantiene);
    expect(deMantiene[0]).toMatchObject({
      accion: 'decision_precio',
      actorEmail: 'admin@test.local',
      motivo: expect.stringContaining(
        'Se mantiene el precio anterior',
      ) as string,
    });

    const deActualiza = await db.reservaciones.historial(actualiza);
    expect(deActualiza[0]).toMatchObject({
      entidad: 'reserva_habitacion',
      accion: 'actualizar',
      cambios: { precioNoche: { antes: 20, despues: 25 } },
      motivo: expect.stringContaining('Precio nuevo aplicado') as string,
    });
  });
});
