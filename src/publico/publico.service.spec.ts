import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Logger,
} from '@nestjs/common';
import { HistorialCambio } from '../historial/historial-cambio.entity';
import { Reservacione } from '../reservaciones/entities/reservacione.entity';
import { ReservacionesService } from '../reservaciones/reservaciones.service';
import {
  BaseDePrueba,
  configuracionDePrueba,
  crearBaseDePrueba,
  fijarHoy,
  solicitud,
} from '../testing/base-de-prueba';
import {
  crearVerificadorCaptcha,
  VerificadorCaptcha,
  VerificadorCaptchaNulo,
} from './captcha/verificador-captcha';
import { SolicitudPublicaDto } from './dto/solicitud-publica.dto';
import { PublicoService } from './publico.service';

const IP = '203.0.113.7';
/** Datos privados que nunca deben aparecer en una respuesta pública. */
const PRIVADOS = {
  nombreIglesia: 'Iglesia Muy Privada',
  nombreContacto: 'Contacto Privado',
  telefonoContacto: '555-PRIVADO',
  emailContacto: 'privado@iglesia.org',
};

describe('PublicoService (base de datos en memoria)', () => {
  let db: BaseDePrueba;
  let publico: PublicoService;
  /** Siembra datos como si existieran antes de activar el modo (sin bloqueos). */
  let interno: ReservacionesService;
  let cabana: number;
  let desayuno: number;

  const preparar = async (
    config: Record<string, unknown> = {},
    captcha: VerificadorCaptcha = new VerificadorCaptchaNulo(),
  ) => {
    await db?.cerrar();
    fijarHoy('2027-01-01');
    db = await crearBaseDePrueba(config);
    publico = new PublicoService(
      db.dataSource,
      db.reservaciones,
      db.configuracion,
      captcha,
    );
    interno = new ReservacionesService(
      db.dataSource,
      db.historial,
      configuracionDePrueba(),
    );
    cabana = (
      await db.habitaciones.create({
        nombre: 'Cabaña A',
        capacidadMax: 20,
        precioActual: 15.5,
        descripcion: 'Junto al lago',
      })
    ).id;
    desayuno = (
      await db.comidas.create({
        tipoMenu: 'D',
        nombre: 'Desayuno',
        precioActual: 3.25,
      })
    ).id;
  };

  afterEach(async () => {
    await db?.cerrar();
    db = undefined as unknown as BaseDePrueba;
    jest.useRealTimers();
    jest.restoreAllMocks();
  });

  /** Reserva interna con datos privados, opcionalmente aprobada. */
  const reservaPrivada = async (
    inicio: string,
    fin: string,
    aprobar = false,
  ) => {
    const r = await interno.create(solicitud(inicio, fin, PRIVADOS));
    if (aprobar) await interno.aprobar(r.id, {});
    return r;
  };

  const sinDatosPrivados = (respuesta: unknown, ids: number[] = []) => {
    const json = JSON.stringify(respuesta);
    for (const valor of Object.values(PRIVADOS)) {
      expect(json).not.toContain(valor);
    }
    expect(json).not.toMatch(/nombreIglesia|nombreContacto|telefono"|email"/);
    for (const id of ids) {
      expect(json).not.toMatch(new RegExp(`"id":${id}[,}]`));
    }
  };

  describe('configuracion', () => {
    it('devuelve los datos del campamento y qué está habilitado', async () => {
      await preparar({
        CAMPAMENTO_NOMBRE: 'Campamento Env',
        CAMPAMENTO_TELEFONO: '+53 1234',
        RESERVAS_COINCIDENCIAS: 'bloquear_todas',
        PRECIOS_PUBLICOS: 'false',
        campamento: { direccion: 'Calle YAML', email: 'yaml@c.local' },
      });
      expect(publico.configuracionPublica()).toEqual({
        campamento: {
          nombre: 'Campamento Env',
          direccion: 'Calle YAML',
          telefono: '+53 1234',
          email: 'yaml@c.local',
        },
        personasMinimas: 80,
        capacidadMaximaTotal: null,
        solicitudPublicaHabilitada: true,
        disponibilidadPublica: true,
        preciosPublicos: false,
        coincidencias: {
          modo: 'bloquear_todas',
          descripcion: expect.any(String) as string,
        },
        captcha: { activo: false, proveedor: null, clavePublica: null },
        maxDiasConsulta: 366,
      });
    });
  });

  describe('disponibilidad', () => {
    beforeEach(() => preparar());

    it('un rango sin reservas está disponible', async () => {
      await expect(
        publico.disponibilidad('2027-03-01', '2027-03-05'),
      ).resolves.toMatchObject({
        disponible: true,
        diasOcupados: [],
        regla: 'permitir',
      });
    });

    it('marca como ocupados solo los días [inicio, fin) de las aprobadas', async () => {
      await reservaPrivada('2027-03-10', '2027-03-13', true);
      const r = await publico.disponibilidad('2027-03-08', '2027-03-20');
      expect(r.disponible).toBe(false);
      expect(r.diasOcupados).toEqual([
        '2027-03-10',
        '2027-03-11',
        '2027-03-12',
      ]);
      // Entrar el día de salida de otra o salir el día que otra entra está libre.
      await expect(
        publico.disponibilidad('2027-03-13', '2027-03-15'),
      ).resolves.toMatchObject({ disponible: true, diasOcupados: [] });
      await expect(
        publico.disponibilidad('2027-03-08', '2027-03-10'),
      ).resolves.toMatchObject({ disponible: true, diasOcupados: [] });
      // Solo devuelve los días dentro del rango consultado.
      await expect(
        publico.disponibilidad('2027-03-12', '2027-03-14'),
      ).resolves.toMatchObject({ diasOcupados: ['2027-03-12'] });
    });

    it('las finalizadas también ocupan; rechazadas y canceladas no', async () => {
      fijarHoy('2027-03-01');
      const f = await reservaPrivada('2027-03-01', '2027-03-03', true);
      await db.reservaciones.finalizar(f.id);
      const c = await reservaPrivada('2027-03-05', '2027-03-07', true);
      await db.reservaciones.cancelar(c.id, 'No vienen');
      const r = await publico.disponibilidad('2027-03-01', '2027-03-10');
      expect(r.diasOcupados).toEqual(['2027-03-01', '2027-03-02']);
    });

    it('con permitir o bloquear_aprobadas las pendientes no impiden ni se muestran', async () => {
      await reservaPrivada('2027-03-10', '2027-03-13');
      for (const modo of ['permitir', 'bloquear_aprobadas']) {
        await preparar({ RESERVAS_COINCIDENCIAS: modo });
        await reservaPrivada('2027-03-10', '2027-03-13');
        const r = await publico.disponibilidad('2027-03-10', '2027-03-13');
        expect(r).toMatchObject({ disponible: true, regla: modo });
        expect(r).not.toHaveProperty('diasConSolicitudes');
      }
    });

    it('con bloquear_todas las pendientes también impiden y se diferencian', async () => {
      await preparar({ RESERVAS_COINCIDENCIAS: 'bloquear_todas' });
      await reservaPrivada('2027-03-10', '2027-03-13');
      await reservaPrivada('2027-03-12', '2027-03-14', true);
      const r = await publico.disponibilidad('2027-03-09', '2027-03-15');
      expect(r).toMatchObject({
        disponible: false,
        regla: 'bloquear_todas',
        diasOcupados: ['2027-03-12', '2027-03-13'],
        diasConSolicitudes: ['2027-03-10', '2027-03-11'],
      });
      await expect(
        publico.disponibilidad('2027-03-14', '2027-03-16'),
      ).resolves.toMatchObject({ disponible: true });
    });

    it('no expone datos de las reservas', async () => {
      const a = await reservaPrivada('2027-03-10', '2027-03-13', true);
      const p = await reservaPrivada('2027-03-20', '2027-03-23');
      sinDatosPrivados(
        await publico.disponibilidad('2027-03-01', '2027-03-31'),
        [a.id, p.id],
      );
    });

    it('valida las fechas y limita el rango a 366 días', async () => {
      await expect(
        publico.disponibilidad('2027-03-05', '2027-03-05'),
      ).rejects.toThrow(BadRequestException);
      await expect(
        publico.disponibilidad('2027-02-30', '2027-03-05'),
      ).rejects.toThrow(BadRequestException);
      await expect(
        publico.disponibilidad('2027-01-01', '2028-01-02'),
      ).resolves.toBeDefined();
      await expect(
        publico.disponibilidad('2027-01-01', '2028-01-03'),
      ).rejects.toThrow('366 días');
    });

    it('con DISPONIBILIDAD_PUBLICA=false responde 403', async () => {
      await preparar({ DISPONIBILIDAD_PUBLICA: 'false' });
      await expect(
        publico.disponibilidad('2027-03-01', '2027-03-05'),
      ).rejects.toThrow(ForbiddenException);
      await expect(publico.calendario('2027-03')).rejects.toThrow(
        /desactivada/,
      );
    });
  });

  describe('calendario', () => {
    it('devuelve los días ocupados del mes, cortando en los bordes', async () => {
      await preparar();
      await reservaPrivada('2027-02-27', '2027-03-02', true);
      await reservaPrivada('2027-03-31', '2027-04-01', true);
      await expect(publico.calendario('2027-02')).resolves.toEqual({
        mes: '2027-02',
        diasOcupados: ['2027-02-27', '2027-02-28'],
        regla: 'permitir',
        descripcionRegla: expect.any(String) as string,
      });
      await expect(publico.calendario('2027-03')).resolves.toMatchObject({
        diasOcupados: ['2027-03-01', '2027-03-31'],
      });
      await expect(publico.calendario('2027-04')).resolves.toMatchObject({
        diasOcupados: [],
      });
    });

    it('diciembre termina el 31 (cambio de año)', async () => {
      await preparar();
      await reservaPrivada('2027-12-30', '2028-01-02', true);
      await expect(publico.calendario('2027-12')).resolves.toMatchObject({
        diasOcupados: ['2027-12-30', '2027-12-31'],
      });
      await expect(publico.calendario('2028-01')).resolves.toMatchObject({
        diasOcupados: ['2028-01-01'],
      });
    });

    it('con bloquear_todas añade los días con solicitudes, diferenciados', async () => {
      await preparar({ RESERVAS_COINCIDENCIAS: 'bloquear_todas' });
      const a = await reservaPrivada('2027-03-05', '2027-03-07', true);
      const p = await reservaPrivada('2027-03-06', '2027-03-09');
      const r = await publico.calendario('2027-03');
      expect(r).toMatchObject({
        diasOcupados: ['2027-03-05', '2027-03-06'],
        diasConSolicitudes: ['2027-03-07', '2027-03-08'],
      });
      sinDatosPrivados(r, [a.id, p.id]);
    });
  });

  describe('catalogo', () => {
    it('solo lo activo y sin campos internos', async () => {
      await preparar();
      const inactiva = await db.habitaciones.create({
        nombre: 'Cabaña cerrada',
        capacidadMax: 10,
        precioActual: 1,
        activo: false,
      });
      await db.comidas.create({
        tipoMenu: 'C',
        nombre: 'Cena retirada',
        precioActual: 2,
        activo: false,
      });
      const c = await publico.catalogo();
      expect(c).toEqual({
        preciosPublicos: true,
        habitaciones: [
          {
            id: cabana,
            nombre: 'Cabaña A',
            descripcion: 'Junto al lago',
            capacidadMax: 20,
            aireAcondicionado: false,
            precioNoche: 15.5,
          },
        ],
        comidas: [
          {
            id: desayuno,
            tipoMenu: 'D',
            numeroItem: 1,
            nombre: 'Desayuno',
            descripcion: null,
            precioPersona: 3.25,
          },
        ],
      });
      expect(JSON.stringify(c)).not.toContain(String(inactiva.nombre));
    });

    it('con PRECIOS_PUBLICOS=false oculta los precios', async () => {
      await preparar({ PRECIOS_PUBLICOS: 'false' });
      const c = await publico.catalogo();
      expect(c.preciosPublicos).toBe(false);
      expect(c.habitaciones[0]).not.toHaveProperty('precioNoche');
      expect(c.comidas[0]).not.toHaveProperty('precioPersona');
    });
  });

  describe('solicitar', () => {
    const datos = (
      inicio = '2027-03-10',
      fin = '2027-03-12',
      extra: Record<string, unknown> = {},
    ) =>
      solicitud(inicio, fin, { ...PRIVADOS, ...extra }) as SolicitudPublicaDto;
    const total = () => db.dataSource.getRepository(Reservacione).count();

    it('crea una solicitud pendiente con habitaciones y comidas y responde solo lo necesario', async () => {
      await preparar();
      const r = await publico.solicitar(
        datos('2027-03-10', '2027-03-12', {
          habitacionesIds: [cabana],
          comidasAsignadas: [
            {
              fecha: '2027-03-10',
              tipoMenu: 'D',
              ordenDia: 1,
              comidaId: desayuno,
            },
          ],
        }),
        IP,
      );
      const guardada = await db.reservaciones.findOne(
        Number(r.codigo.replace('SOL-', '')),
      );
      expect(guardada).toMatchObject({
        estado: 'P',
        nombreIglesia: PRIVADOS.nombreIglesia,
      });
      expect(guardada.habitaciones).toHaveLength(1);
      expect(guardada.comidas).toHaveLength(1);
      expect(r).toEqual({
        codigo: `SOL-${String(guardada.id).padStart(6, '0')}`,
        fechaInicio: '2027-03-10',
        fechaFin: '2027-03-12',
        cantPersonas: 80,
        estado: 'pendiente',
        mensaje: expect.any(String) as string,
        // 2 noches × 15.5 + 80 personas × 3.25
        costosEstimados: {
          noches: 2,
          habitaciones: 31,
          comidas: 260,
          total: 291,
        },
        disponibilidad: {
          fechasLibres: true,
          aviso: 'Las fechas están libres.',
        },
      });
      sinDatosPrivados(r);
    });

    it('avisa si hay otras solicitudes para esas fechas, sin decir cuáles', async () => {
      await preparar();
      const otra = await reservaPrivada('2027-03-11', '2027-03-13');
      const r = await publico.solicitar(datos(), IP);
      expect(r.disponibilidad).toEqual({
        fechasLibres: false,
        aviso:
          'Hay otras solicitudes o reservas para esas fechas; la aprobación depende del campamento.',
      });
      sinDatosPrivados(r, [otra.id]);
    });

    it('registra en el historial el motivo "Solicitud pública" y la IP', async () => {
      await preparar();
      const r = await publico.solicitar(
        datos('2027-03-10', '2027-03-12', { habitacionesIds: [cabana] }),
        IP,
      );
      const id = Number(r.codigo.replace('SOL-', ''));
      const registros = await db.dataSource
        .getRepository(HistorialCambio)
        .findBy({ reservacionId: id });
      expect(registros.length).toBeGreaterThanOrEqual(2);
      for (const registro of registros) {
        expect(registro).toMatchObject({
          accion: 'crear',
          motivo: 'Solicitud pública',
          ip: IP,
          actorId: null,
          actorEmail: null,
        });
      }
    });

    it('aplica las mismas validaciones que la creación interna', async () => {
      await preparar();
      await expect(
        publico.solicitar(datos('2026-12-01', '2026-12-03'), IP),
      ).rejects.toThrow('fechas pasadas');
      await expect(
        publico.solicitar(
          datos('2027-03-10', '2027-03-12', {
            habitacionesIds: [999],
          }),
          IP,
        ),
      ).rejects.toThrow('habitación con id 999');
      expect(await total()).toBe(0);
    });

    it('aplica el modo de coincidencias sin revelar la otra reserva', async () => {
      await preparar({ RESERVAS_COINCIDENCIAS: 'bloquear_aprobadas' });
      const a = await reservaPrivada('2027-03-11', '2027-03-13', true);
      const error = await publico
        .solicitar(datos(), IP)
        .catch((e: unknown) => e);
      expect(error).toBeInstanceOf(ConflictException);
      sinDatosPrivados((error as ConflictException).getResponse(), [a.id]);
      expect(await total()).toBe(1);
    });

    it('con SOLICITUD_PUBLICA_HABILITADA=false responde 403 y no guarda nada', async () => {
      await preparar({ SOLICITUD_PUBLICA_HABILITADA: 'false' });
      await expect(publico.solicitar(datos(), IP)).rejects.toThrow(
        ForbiddenException,
      );
      expect(await total()).toBe(0);
    });

    it('con PRECIOS_PUBLICOS=false y DISPONIBILIDAD_PUBLICA=false omite costos y aviso', async () => {
      await preparar({
        PRECIOS_PUBLICOS: 'false',
        DISPONIBILIDAD_PUBLICA: 'false',
      });
      const r = await publico.solicitar(datos(), IP);
      expect(r).not.toHaveProperty('costosEstimados');
      expect(r).not.toHaveProperty('disponibilidad');
      expect(r.estado).toBe('pendiente');
    });

    it('campo trampa relleno: responde como un éxito, no guarda nada y lo registra', async () => {
      await preparar();
      const aviso = jest
        .spyOn(Logger.prototype, 'warn')
        .mockImplementation(() => undefined);
      const r = await publico.solicitar(
        datos('2027-03-10', '2027-03-12', { sitioWeb: 'http://spam.example' }),
        IP,
      );
      expect(r).toMatchObject({
        codigo: expect.stringMatching(/^SOL-\d{6}$/) as string,
        estado: 'pendiente',
        fechaInicio: '2027-03-10',
        fechaFin: '2027-03-12',
      });
      expect(Object.keys(r).sort()).toEqual(
        Object.keys(await publico.solicitar(datos(), IP)).sort(),
      );
      expect(await total()).toBe(1); // solo la segunda, la legítima
      expect(aviso).toHaveBeenCalledWith(expect.stringContaining('trampa'));
      expect(aviso).toHaveBeenCalledWith(expect.stringContaining(IP));
    });

    it('campo trampa vacío o con espacios no bloquea', async () => {
      await preparar();
      await publico.solicitar(
        datos('2027-03-10', '2027-03-12', { sitioWeb: '  ' }),
        IP,
      );
      expect(await total()).toBe(1);
    });

    it('llama al verificador de CAPTCHA con el token y la IP, y rechaza si falla', async () => {
      const verificar = jest.fn().mockResolvedValue(false);
      await preparar(
        {},
        { proveedor: 'prueba', activo: true, clavePublica: 'clave', verificar },
      );
      await expect(
        publico.solicitar(
          datos('2027-03-10', '2027-03-12', { captchaToken: 'tok' }),
          IP,
        ),
      ).rejects.toThrow('CAPTCHA');
      expect(verificar).toHaveBeenCalledWith('tok', IP);
      expect(await total()).toBe(0);

      verificar.mockResolvedValue(true);
      await publico.solicitar(
        datos('2027-03-10', '2027-03-12', { captchaToken: 'tok' }),
        IP,
      );
      expect(await total()).toBe(1);
      expect(publico.configuracionPublica().captcha).toEqual({
        activo: true,
        proveedor: 'prueba',
        clavePublica: 'clave',
      });
    });

    it('la configuración pública expone la clave pública y nunca el secreto', async () => {
      const config = {
        CAPTCHA_PROVEEDOR: 'turnstile',
        CAPTCHA_SECRETO: 'secreto-que-no-debe-salir',
        CAPTCHA_CLAVE_PUBLICA: 'clave-publica-del-widget',
      };
      await preparar(config);
      const conCaptcha = new PublicoService(
        db.dataSource,
        db.reservaciones,
        db.configuracion,
        crearVerificadorCaptcha(db.configuracion.valores.captcha),
      );
      const respuesta = conCaptcha.configuracionPublica();
      expect(respuesta.captcha).toEqual({
        activo: true,
        proveedor: 'turnstile',
        clavePublica: 'clave-publica-del-widget',
      });
      expect(JSON.stringify(respuesta)).not.toContain(
        'secreto-que-no-debe-salir',
      );
    });

    it('el verificador nulo no exige token', async () => {
      await expect(new VerificadorCaptchaNulo().verificar()).resolves.toBe(
        true,
      );
    });
  });
});
