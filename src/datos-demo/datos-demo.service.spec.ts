import { Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { User } from '../auth/entities/user.entity';
import { Comida } from '../comidas/entities/comida.entity';
import { seSolapan, sumarDias, toDia } from '../common/fechas';
import { Habitacione } from '../habitaciones/entities/habitacione.entity';
import { HistorialCambio } from '../historial/historial-cambio.entity';
import { ReservaComida } from '../reservaciones/entities/reserva-comida.entity';
import { ReservaHabitacion } from '../reservaciones/entities/reserva-habitacion.entity';
import { Reservacione } from '../reservaciones/entities/reservacione.entity';
import {
  BaseDePrueba,
  crearBaseDePrueba,
  fijarHoy,
} from '../testing/base-de-prueba';
import { UsuariosService } from '../usuarios/usuarios.service';
import {
  CAMBIO_PRECIO_DEMO,
  COMIDAS_DEMO,
  HABITACIONES_DEMO,
  RESERVAS_DEMO,
  USUARIOS_DEMO,
} from './datos-demo';
import { DatosDemoService } from './datos-demo.service';

const HOY = '2027-03-10';

/** Reservas por estado al terminar la carga. */
const ESTADOS_FINALES = { P: 4, A: 6, R: 3, C: 3, F: 5 };

function servicio(db: BaseDePrueba, env: Record<string, string> = {}) {
  const valores = new Map(Object.entries(env));
  return new DatosDemoService(
    db.dataSource,
    db.habitaciones,
    db.comidas,
    db.reservaciones,
    new UsuariosService(db.dataSource.getRepository(User)),
    db.configuracion,
    { get: (clave: string) => valores.get(clave) } as unknown as ConfigService,
  );
}

async function conteos(db: BaseDePrueba) {
  const m = db.dataSource.manager;
  return {
    habitaciones: await m.count(Habitacione),
    comidas: await m.count(Comida),
    reservaciones: await m.count(Reservacione),
    lineasHabitacion: await m.count(ReservaHabitacion),
    lineasComida: await m.count(ReservaComida),
    usuarios: await m.count(User),
    historial: await m.count(HistorialCambio),
  };
}

describe('Datos de demostración (base de datos en memoria)', () => {
  let db: BaseDePrueba;

  beforeEach(() => fijarHoy(HOY));

  afterEach(async () => {
    await db.cerrar();
    jest.useRealTimers();
  });

  describe('con la base vacía', () => {
    beforeEach(async () => {
      db = await crearBaseDePrueba();
    });

    it('carga el catálogo, los usuarios y reservas en todos los estados', async () => {
      const resumen = await servicio(db, {
        DATOS_DEMO_PASSWORD: 'clave-demo-123',
      }).cargar();

      expect(resumen).toEqual({
        habitaciones: HABITACIONES_DEMO.length,
        comidas: COMIDAS_DEMO.length,
        usuarios: USUARIOS_DEMO.length,
        reservaciones: ESTADOS_FINALES,
        omitidas: [],
      });

      const usuarios = await db.dataSource.getRepository(User).find();
      expect(usuarios.map((u) => u.rol).sort()).toEqual(['staff', 'viewer']);

      const reservas = await db.reservaciones.findAll();
      expect(reservas).toHaveLength(RESERVAS_DEMO.length);
      for (const reserva of reservas) {
        const inicio = toDia(reserva.fechaInicio);
        const fin = toDia(reserva.fechaFin);
        expect(reserva.habitaciones.length).toBeGreaterThan(0);
        expect(reserva.comidas.length).toBeGreaterThan(0);
        for (const linea of reserva.comidas) {
          expect(toDia(linea.fecha) >= inicio).toBe(true);
          expect(toDia(linea.fecha) <= fin).toBe(true);
        }
        expect(reserva.cantPersonas).toBeGreaterThanOrEqual(80);
        if (reserva.estado === 'F') expect(fin < HOY).toBe(true);
        if (['R', 'C'].includes(reserva.estado)) {
          expect(reserva.motivoEstado).toBeTruthy();
        }
      }

      // Nunca dos aprobadas o finalizadas en la misma fecha.
      const exclusivas = reservas.filter((r) => ['A', 'F'].includes(r.estado));
      for (const a of exclusivas) {
        for (const b of exclusivas) {
          if (a.id === b.id) continue;
          expect(
            seSolapan(
              toDia(a.fechaInicio),
              toDia(a.fechaFin),
              toDia(b.fechaInicio),
              toDia(b.fechaFin),
            ),
          ).toBe(false);
        }
      }

      // Pendientes que se cruzan entre sí y con una aprobada.
      const pendientes = reservas.filter((r) => r.estado === 'P');
      const conflictivas = pendientes.filter((p) =>
        exclusivas.some((a) =>
          seSolapan(
            toDia(p.fechaInicio),
            toDia(p.fechaFin),
            toDia(a.fechaInicio),
            toDia(a.fechaFin),
          ),
        ),
      );
      expect(conflictivas.length).toBeGreaterThanOrEqual(2);
      expect(await db.reservaciones.conflictos(conflictivas[0].id)).toEqual(
        expect.arrayContaining([
          expect.objectContaining({ id: conflictivas[1].id, estado: 'P' }),
          expect.objectContaining({ estado: 'A' }),
        ]),
      );
    });

    it('calcula las fechas respecto a hoy y las reparte meses antes y después', async () => {
      await servicio(db).cargar();
      const reservas = await db.reservaciones.findAll();
      const porIglesia = new Map(reservas.map((r) => [r.nombreIglesia, r]));
      for (const datos of RESERVAS_DEMO) {
        const reserva = porIglesia.get(datos.nombreIglesia)!;
        expect(toDia(reserva.fechaInicio)).toBe(sumarDias(HOY, datos.inicio));
        expect(toDia(reserva.fechaFin)).toBe(sumarDias(HOY, datos.fin));
        expect(reserva.estado).toBe(datos.estado);
      }

      const inicios = reservas.map((r) => toDia(r.fechaInicio)).sort();
      const fines = reservas.map((r) => toDia(r.fechaFin)).sort();
      expect(inicios[0] <= sumarDias(HOY, -150)).toBe(true);
      expect(fines[fines.length - 1] >= sumarDias(HOY, 150)).toBe(true);

      // Todo lo que ya terminó está cerrado: las aprobadas pasadas ya son F,
      // sin depender de una finalización automática.
      const pasadas = reservas.filter((r) => toDia(r.fechaFin) < HOY);
      expect(new Set(pasadas.map((r) => r.estado))).toEqual(
        new Set(['F', 'R', 'C']),
      );
      expect(pasadas.filter((r) => r.estado === 'F')).toHaveLength(
        ESTADOS_FINALES.F,
      );

      // Una aprobada en curso.
      const enCurso = reservas.filter(
        (r) => toDia(r.fechaInicio) <= HOY && HOY < toDia(r.fechaFin),
      );
      expect(enCurso.map((r) => r.estado)).toEqual(['A']);

      // Aprobadas y pendientes en el futuro.
      const futuras = reservas.filter((r) => toDia(r.fechaInicio) > HOY);
      expect(futuras.some((r) => r.estado === 'A')).toBe(true);
      expect(futuras.some((r) => r.estado === 'P')).toBe(true);
    });

    it('cada reserva deja historial de su creación y de sus cambios de estado', async () => {
      await servicio(db).cargar();
      for (const reserva of await db.reservaciones.findAll()) {
        const historial = await db.reservaciones.historial(reserva.id);
        expect(historial.length).toBeGreaterThan(
          reserva.estado === 'P' ? 0 : 1,
        );
      }
    });

    it('deja un cambio de precio con su decisión en las reservas abiertas', async () => {
      await servicio(db).cargar();
      const habitacion = await db.dataSource
        .getRepository(Habitacione)
        .findOneByOrFail({ nombre: CAMBIO_PRECIO_DEMO.habitacion });
      expect(habitacion.precioActual).toBe(CAMBIO_PRECIO_DEMO.precioNuevo);

      const cambios = await db.habitaciones.historialPrecios(habitacion.id);
      expect(cambios.length).toBeGreaterThan(0);

      const reservas = await db.reservaciones.findAll();
      const precios = (estado: string) =>
        reservas
          .filter((r) => r.estado === estado && toDia(r.fechaFin) >= HOY)
          .flatMap((r) => r.habitaciones)
          .filter((l) => l.habitacionId === habitacion.id)
          .map((l) => l.precioNoche);
      expect(new Set(precios('P'))).toEqual(
        new Set([CAMBIO_PRECIO_DEMO.precioNuevo]),
      );
      expect(precios('A').length).toBeGreaterThan(0);
      expect(precios('A')).not.toContain(CAMBIO_PRECIO_DEMO.precioNuevo);
    });

    it('cargar dos veces no duplica nada', async () => {
      const demo = servicio(db, { DATOS_DEMO_PASSWORD: 'clave-demo-123' });
      await demo.cargar();
      const antes = await conteos(db);

      expect(await demo.cargar()).toBeNull();
      expect(await conteos(db)).toEqual(antes);
    });

    it('sin DATOS_DEMO_PASSWORD carga todo menos los usuarios y lo avisa', async () => {
      const aviso = jest.spyOn(Logger.prototype, 'warn');
      const resumen = await servicio(db).cargar();
      expect(resumen).toEqual({
        habitaciones: HABITACIONES_DEMO.length,
        comidas: COMIDAS_DEMO.length,
        usuarios: 0,
        reservaciones: ESTADOS_FINALES,
        omitidas: [],
      });
      expect(await db.dataSource.getRepository(User).count()).toBe(0);
      expect(aviso).toHaveBeenCalledWith(
        expect.stringContaining('DATOS_DEMO_PASSWORD no está definida'),
      );
      aviso.mockRestore();
    });

    it('con otro día de carga las fechas se mueven con él', async () => {
      const otroHoy = '2027-08-01';
      fijarHoy(otroHoy);
      await servicio(db).cargar();
      const reservas = await db.reservaciones.findAll();
      expect(reservas.map((r) => toDia(r.fechaInicio)).sort()).toEqual(
        RESERVAS_DEMO.map((d) => sumarDias(otroHoy, d.inicio)).sort(),
      );
      expect(reservas.filter((r) => r.estado === 'F')).toHaveLength(
        ESTADOS_FINALES.F,
      );
    });

    it('con una DATOS_DEMO_PASSWORD demasiado corta no crea usuarios', async () => {
      const resumen = await servicio(db, {
        DATOS_DEMO_PASSWORD: 'corta',
      }).cargar();
      expect(resumen?.usuarios).toBe(0);
    });

    it('al arrancar solo carga con DATOS_DEMO=true', async () => {
      await servicio(db).onApplicationBootstrap();
      await servicio(db, { DATOS_DEMO: 'false' }).onApplicationBootstrap();
      expect((await conteos(db)).reservaciones).toBe(0);

      await servicio(db, { DATOS_DEMO: 'true' }).onApplicationBootstrap();
      expect((await conteos(db)).reservaciones).toBe(RESERVAS_DEMO.length);
    });
  });

  it('con datos existentes no carga nada', async () => {
    db = await crearBaseDePrueba();
    await db.comidas.create({
      tipoMenu: 'D',
      nombre: 'Desayuno de la casa',
      precioActual: 3,
    });
    const antes = await conteos(db);

    expect(
      await servicio(db, { DATOS_DEMO_PASSWORD: 'clave-demo-123' }).cargar(),
    ).toBeNull();
    expect(await conteos(db)).toEqual(antes);
  });

  it('una habitación eliminada también cuenta como dato existente', async () => {
    db = await crearBaseDePrueba();
    const habitacion = await db.habitaciones.create({
      nombre: 'Temporal',
      capacidadMax: 2,
      precioActual: 10,
    });
    await db.habitaciones.remove(habitacion.id);

    expect(await servicio(db).cargar()).toBeNull();
    expect((await conteos(db)).reservaciones).toBe(0);
  });

  it('con RESERVAS_COINCIDENCIAS=bloquear_aprobadas también cubre todos los estados', async () => {
    db = await crearBaseDePrueba({
      RESERVAS_COINCIDENCIAS: 'bloquear_aprobadas',
    });
    const resumen = await servicio(db).cargar();
    expect(resumen?.reservaciones).toEqual(ESTADOS_FINALES);
    expect(resumen?.omitidas).toEqual([]);
  });

  it('con RESERVAS_COINCIDENCIAS=bloquear_todas omite las que se cruzan y carga el resto', async () => {
    db = await crearBaseDePrueba({ RESERVAS_COINCIDENCIAS: 'bloquear_todas' });
    const resumen = await servicio(db).cargar();
    expect(resumen?.omitidas.length).toBeGreaterThan(0);
    expect(resumen?.reservaciones.F).toBe(ESTADOS_FINALES.F);
    expect(resumen?.reservaciones.A).toBe(ESTADOS_FINALES.A);
  });
});
