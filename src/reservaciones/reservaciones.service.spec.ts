import {
  BadRequestException,
  ConflictException,
  NotFoundException,
} from '@nestjs/common';
import { conContexto } from '../historial/contexto';
import {
  BaseDePrueba,
  crearBaseDePrueba,
  fijarHoy,
  solicitud,
} from '../testing/base-de-prueba';
import { Reservacione } from './entities/reservacione.entity';

describe('ReservacionesService (base de datos en memoria)', () => {
  let db: BaseDePrueba;
  let cabanaA: number;
  let cabanaB: number;
  let desayuno: number;
  let almuerzo: number;

  beforeEach(async () => {
    fijarHoy('2027-01-01');
    db = await crearBaseDePrueba();
    cabanaA = (
      await db.habitaciones.create({
        nombre: 'Cabaña A',
        capacidadMax: 20,
        precioActual: 15.5,
      })
    ).id;
    cabanaB = (
      await db.habitaciones.create({
        nombre: 'Cabaña B',
        capacidadMax: 30,
        precioActual: 10,
      })
    ).id;
    desayuno = (
      await db.comidas.create({
        tipoMenu: 'D',
        nombre: 'Desayuno',
        precioActual: 3.25,
      })
    ).id;
    almuerzo = (
      await db.comidas.create({
        tipoMenu: 'M',
        nombre: 'Pollo',
        precioActual: 5,
      })
    ).id;
  });

  afterEach(async () => {
    await db.cerrar();
    jest.useRealTimers();
  });

  const crear = (
    inicio: string,
    fin: string,
    extra: Record<string, unknown> = {},
  ) => db.reservaciones.create(solicitud(inicio, fin, extra));

  describe('crear', () => {
    it('guarda precio y condiciones de cada habitación y comida y calcula el costo', async () => {
      const reserva = await crear('2027-02-10', '2027-02-12', {
        habitacionesIds: [cabanaA, cabanaB],
        comidasAsignadas: [
          {
            fecha: '2027-02-10',
            tipoMenu: 'D',
            ordenDia: 1,
            comidaId: desayuno,
          },
          {
            fecha: '2027-02-12',
            tipoMenu: 'M',
            ordenDia: 1,
            comidaId: almuerzo,
          },
        ],
      });

      expect(reserva.estado).toBe('P');
      expect(reserva.habitaciones).toEqual([
        expect.objectContaining({
          habitacionId: cabanaA,
          nombre: 'Cabaña A',
          capacidadMax: 20,
          precioNoche: 15.5,
          noches: 2,
          subtotal: 31,
        }),
        expect.objectContaining({ habitacionId: cabanaB, subtotal: 20 }),
      ]);
      expect(reserva.comidas[0]).toMatchObject({
        comidaId: desayuno,
        nombre: 'Desayuno',
        numeroItem: 1,
        precioPersona: 3.25,
        personas: 80,
        subtotal: 260,
      });
      // (15.50 + 10) × 2 noches + (3.25 + 5) × 80 personas
      expect(reserva.costos).toEqual({
        noches: 2,
        habitaciones: 51,
        comidas: 660,
        total: 711,
      });
    });

    it('permite solicitudes con fechas que se cruzan', async () => {
      await crear('2027-02-10', '2027-02-12', { habitacionesIds: [cabanaA] });
      await expect(
        crear('2027-02-11', '2027-02-13', { habitacionesIds: [cabanaA] }),
      ).resolves.toMatchObject({ estado: 'P' });
    });

    it.each([
      ['fin igual al inicio', '2027-02-10', '2027-02-10', 'posterior'],
      ['fin antes del inicio', '2027-02-10', '2027-02-09', 'posterior'],
      ['fechas pasadas', '2026-12-30', '2027-01-02', 'fechas pasadas'],
    ])('rechaza %s', async (_caso, inicio, fin, mensaje) => {
      await expect(crear(inicio, fin)).rejects.toThrow(mensaje);
    });

    it('rechaza nombres vacíos', async () => {
      await expect(
        crear('2027-02-10', '2027-02-12', { nombreIglesia: '   ' }),
      ).rejects.toThrow('nombre de la iglesia');
    });

    it('rechaza habitaciones y comidas inexistentes o inactivas', async () => {
      await expect(
        crear('2027-02-10', '2027-02-12', { habitacionesIds: [999] }),
      ).rejects.toThrow(NotFoundException);

      await db.habitaciones.update(cabanaB, { activo: false });
      await expect(
        crear('2027-02-10', '2027-02-12', { habitacionesIds: [cabanaB] }),
      ).rejects.toThrow('inactiva');

      await db.comidas.update(almuerzo, { activo: false });
      await expect(
        crear('2027-02-10', '2027-02-12', {
          comidasAsignadas: [
            {
              fecha: '2027-02-10',
              tipoMenu: 'M',
              ordenDia: 1,
              comidaId: almuerzo,
            },
          ],
        }),
      ).rejects.toThrow('inactiva');
    });

    it('rechaza comidas fuera de la estancia, de otro tipo o en un turno repetido', async () => {
      const plan = (asignaciones: object[]) =>
        crear('2027-02-10', '2027-02-12', { comidasAsignadas: asignaciones });

      await expect(
        plan([
          {
            fecha: '2027-02-13',
            tipoMenu: 'D',
            ordenDia: 1,
            comidaId: desayuno,
          },
        ]),
      ).rejects.toThrow('fuera de la estancia');
      await expect(
        plan([
          {
            fecha: '2027-02-10',
            tipoMenu: 'M',
            ordenDia: 1,
            comidaId: desayuno,
          },
        ]),
      ).rejects.toThrow('es de tipo D');
      await expect(
        plan([
          {
            fecha: '2027-02-10',
            tipoMenu: 'D',
            ordenDia: 1,
            comidaId: desayuno,
          },
          {
            fecha: '2027-02-10',
            tipoMenu: 'D',
            ordenDia: 1,
            comidaId: desayuno,
          },
        ]),
      ).rejects.toThrow('repetido');
    });
  });

  describe('límite opcional de personas', () => {
    it('sin configurar no hay límite', async () => {
      await expect(
        crear('2027-02-10', '2027-02-12', { cantPersonas: 5000 }),
      ).resolves.toBeDefined();
    });

    it('si se configura, limita las personas por reserva', async () => {
      const conLimite = await crearBaseDePrueba({
        campamento: { capacidadMaximaTotal: 150 },
      });
      try {
        await expect(
          conLimite.reservaciones.create(
            solicitud('2027-02-10', '2027-02-12', { cantPersonas: 151 }),
          ),
        ).rejects.toThrow('como máximo 150 personas');
        const r = await conLimite.reservaciones.create(
          solicitud('2027-02-10', '2027-02-12', { cantPersonas: 150 }),
        );
        await expect(
          conLimite.reservaciones.update(r.id, { cantPersonas: 200 }),
        ).rejects.toThrow('como máximo 150 personas');
      } finally {
        await conLimite.cerrar();
      }
    });
  });

  describe('aprobar: una sola reserva aprobada por fecha', () => {
    it('aprueba, rechaza las pendientes indicadas y deja bloqueadas las demás', async () => {
      const r1 = await crear('2027-02-10', '2027-02-12');
      const r2 = await crear('2027-02-11', '2027-02-13');
      const r3 = await crear('2027-02-09', '2027-02-11');
      const r4 = await crear('2027-02-12', '2027-02-14'); // entra el día de salida

      expect(
        (await db.reservaciones.conflictos(r1.id)).map((r) => r.id),
      ).toEqual([r2.id, r3.id]);

      const resultado = await db.reservaciones.aprobar(r1.id, {
        rechazarIds: [r2.id],
        motivoRechazo: 'Fechas asignadas a otra iglesia',
      });

      expect(resultado.reserva.estado).toBe('A');
      expect(resultado.rechazadas).toEqual([r2.id]);
      expect(resultado.pendientesBloqueadas.map((r) => r.id)).toEqual([r3.id]);
      await expect(db.reservaciones.findOne(r2.id)).resolves.toMatchObject({
        estado: 'R',
        motivoEstado: 'Fechas asignadas a otra iglesia',
      });

      await expect(db.reservaciones.aprobar(r3.id, {})).rejects.toThrow(
        ConflictException,
      );
      await expect(db.reservaciones.aprobar(r4.id, {})).resolves.toBeDefined();
    });

    it('al cancelar la aprobada se puede aprobar otra pendiente', async () => {
      const r1 = await crear('2027-02-10', '2027-02-12');
      const r2 = await crear('2027-02-11', '2027-02-13');
      await db.reservaciones.aprobar(r1.id, {});
      await db.reservaciones.cancelar(r1.id, 'La iglesia canceló');

      await expect(db.reservaciones.aprobar(r2.id, {})).resolves.toMatchObject({
        reserva: { estado: 'A' },
      });
    });

    it('rechaza rechazarIds que no son pendientes que se crucen', async () => {
      const r1 = await crear('2027-02-10', '2027-02-12');
      const lejos = await crear('2027-03-01', '2027-03-03');

      await expect(
        db.reservaciones.aprobar(r1.id, { rechazarIds: [lejos.id] }),
      ).rejects.toThrow('no es una solicitud pendiente');
      await expect(db.reservaciones.findOne(r1.id)).resolves.toMatchObject({
        estado: 'P',
      });
    });

    it('una finalizada también ocupa sus fechas', async () => {
      const r1 = await crear('2027-01-01', '2027-01-03');
      const r2 = await crear('2027-01-02', '2027-01-04');
      await db.reservaciones.aprobar(r1.id, {});
      await db.reservaciones.finalizar(r1.id);

      await expect(db.reservaciones.aprobar(r2.id, {})).rejects.toThrow(
        'ocupadas por la reserva',
      );
    });

    it('una aprobada no puede moverse a fechas ocupadas por otra aprobada', async () => {
      const r1 = await crear('2027-02-10', '2027-02-12');
      const r2 = await crear('2027-02-12', '2027-02-14');
      await db.reservaciones.aprobar(r1.id, {});
      await db.reservaciones.aprobar(r2.id, {});

      await expect(
        db.reservaciones.update(r1.id, { fechaFin: '2027-02-13' }),
      ).rejects.toThrow(ConflictException);
    });
  });

  describe('transiciones de estado', () => {
    it('solo se cambia el estado con los endpoints de estado', async () => {
      const r = await crear('2027-02-10', '2027-02-12');
      await expect(
        db.reservaciones.update(r.id, { estado: 'A' }),
      ).rejects.toThrow('no se cambia con PATCH');
    });

    it.each([
      [
        'aprobar una rechazada',
        'R',
        (id: number) => db.reservaciones.aprobar(id, {}),
      ],
      [
        'rechazar una aprobada',
        'A',
        (id: number) => db.reservaciones.rechazar(id, 'x'),
      ],
      [
        'cancelar una finalizada',
        'F',
        (id: number) => db.reservaciones.cancelar(id, 'x'),
      ],
      [
        'finalizar una pendiente',
        'P',
        (id: number) => db.reservaciones.finalizar(id),
      ],
    ])('no permite %s', async (_caso, estado, accion) => {
      const r = await crear('2027-01-01', '2027-01-03');
      await db.dataSource
        .getRepository(Reservacione)
        .update(r.id, { estado: estado as Reservacione['estado'] });
      await expect(accion(r.id)).rejects.toThrow(BadRequestException);
    });

    it('no finaliza una reserva cuya estancia no ha empezado', async () => {
      const r = await crear('2027-02-10', '2027-02-12');
      await db.reservaciones.aprobar(r.id, {});
      await expect(db.reservaciones.finalizar(r.id)).rejects.toThrow(
        'aún no ha empezado',
      );
    });
  });

  describe('editar', () => {
    it('lo que sigue conserva su precio y lo nuevo toma el vigente', async () => {
      const r = await crear('2027-02-10', '2027-02-12', {
        habitacionesIds: [cabanaA],
        comidasAsignadas: [
          {
            fecha: '2027-02-10',
            tipoMenu: 'D',
            ordenDia: 1,
            comidaId: desayuno,
          },
        ],
      });
      // Precio nuevo, manteniendo el anterior en la reserva.
      await db.habitaciones.update(cabanaA, {
        precioActual: 99,
        aplicarPrecioATodas: 'anterior',
      });

      const editada = await db.reservaciones.update(r.id, {
        habitacionesIds: [cabanaA, cabanaB],
        comidasAsignadas: [
          {
            fecha: '2027-02-10',
            tipoMenu: 'D',
            ordenDia: 1,
            comidaId: desayuno,
          },
          {
            fecha: '2027-02-11',
            tipoMenu: 'M',
            ordenDia: 1,
            comidaId: almuerzo,
          },
        ],
        cantPersonas: 100,
      });

      expect(editada.habitaciones.map((l) => l.precioNoche)).toEqual([
        15.5, 10,
      ]);
      expect(editada.comidas.map((l) => l.precioPersona)).toEqual([3.25, 5]);
      expect(editada.costos).toMatchObject({ habitaciones: 51, comidas: 825 });
    });

    it('quitar algo y volver a añadirlo toma el precio vigente', async () => {
      const r = await crear('2027-02-10', '2027-02-12', {
        habitacionesIds: [cabanaA],
      });
      await db.habitaciones.update(cabanaA, {
        precioActual: 20,
        aplicarPrecioATodas: 'anterior',
      });
      await db.reservaciones.update(r.id, { habitacionesIds: [] });
      const editada = await db.reservaciones.update(r.id, {
        habitacionesIds: [cabanaA],
      });
      expect(editada.habitaciones[0].precioNoche).toBe(20);
    });

    it('permite borrar email y observaciones con null', async () => {
      const r = await crear('2027-02-10', '2027-02-12', {
        emailContacto: 'a@b.org',
        observaciones: 'algo',
      });
      await expect(
        db.reservaciones.update(r.id, {
          emailContacto: null,
          observaciones: null,
        }),
      ).resolves.toMatchObject({ emailContacto: null, observaciones: null });
    });

    it('al acortar la estancia exige quitar las comidas que quedan fuera', async () => {
      const r = await crear('2027-02-10', '2027-02-14', {
        comidasAsignadas: [
          {
            fecha: '2027-02-13',
            tipoMenu: 'D',
            ordenDia: 1,
            comidaId: desayuno,
          },
        ],
      });
      await expect(
        db.reservaciones.update(r.id, { fechaFin: '2027-02-12' }),
      ).rejects.toThrow('fuera de la estancia');
    });

    it('no edita reservas cerradas ni terminadas', async () => {
      const cancelada = await crear('2027-02-10', '2027-02-12');
      await db.reservaciones.cancelar(cancelada.id, 'x');
      await expect(
        db.reservaciones.update(cancelada.id, { cantPersonas: 90 }),
      ).rejects.toThrow('congelados');

      const terminada = await crear('2027-01-01', '2027-01-03');
      fijarHoy('2027-01-04');
      await expect(
        db.reservaciones.update(terminada.id, { cantPersonas: 90 }),
      ).rejects.toThrow('ya terminó');
      await expect(
        db.reservaciones.cancelar(terminada.id, 'x'),
      ).rejects.toThrow('ya terminó');
    });
  });

  describe('trazabilidad', () => {
    it('registra quién y por qué en el historial de la reserva y sus líneas', async () => {
      const actor = { actorId: 7, actorEmail: 'staff@test.local' };
      const r = await conContexto(actor, () =>
        crear('2027-02-10', '2027-02-12', { habitacionesIds: [cabanaA] }),
      );
      await conContexto(actor, () =>
        db.reservaciones.rechazar(r.id, 'Sin cupo para ese grupo'),
      );

      const historial = await db.reservaciones.historial(r.id);
      expect(historial.every((h) => h.actorEmail === 'staff@test.local')).toBe(
        true,
      );
      expect(historial).toEqual(
        expect.arrayContaining([
          expect.objectContaining({
            entidad: 'reservacion',
            accion: 'actualizar',
            motivo: 'Sin cupo para ese grupo',
            cambios: expect.objectContaining({
              estado: { antes: 'P', despues: 'R' },
            }) as object,
          }),
          expect.objectContaining({
            entidad: 'reserva_habitacion',
            accion: 'crear',
            reservacionId: r.id,
          }),
        ]),
      );
    });

    it('el borrado es lógico: la reserva desaparece pero su historial queda', async () => {
      const r = await crear('2027-02-10', '2027-02-12', {
        habitacionesIds: [cabanaA],
      });
      await db.reservaciones.remove(r.id);

      await expect(db.reservaciones.findOne(r.id)).rejects.toThrow(
        NotFoundException,
      );
      const historial = await db.reservaciones.historial(r.id);
      expect(historial[0]).toMatchObject({ accion: 'eliminar' });
      // Las líneas siguen en la base con su precio.
      const fila = await db.dataSource.getRepository(Reservacione).findOne({
        where: { id: r.id },
        relations: { habitaciones: true },
        withDeleted: true,
      });
      expect(fila?.habitaciones[0].precioNoche).toBe(15.5);
    });
  });
});
