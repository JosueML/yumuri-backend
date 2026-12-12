import { Global, Logger, Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Test } from '@nestjs/testing';
import { ConfiguracionCampamentoService } from '../config/configuracion-campamento.service';
import { VerificadorCaptchaNulo } from '../publico/captcha/verificador-captcha';
import { PublicoService } from '../publico/publico.service';
import { ReservacionesService } from '../reservaciones/reservaciones.service';
import {
  BaseDePrueba,
  configuracionDePrueba,
  crearBaseDePrueba,
  fijarHoy,
  solicitud,
} from '../testing/base-de-prueba';
import { resolverConfiguracionCorreo } from './configuracion-correo';
import { CorreoModule } from './correo.module';
import { NotificacionesService } from './notificaciones.service';
import {
  MensajeCorreo,
  TRANSPORTE_CORREO,
  TransporteCorreo,
} from './transporte-correo';

const SMTP = {
  SMTP_HOST: 'smtp.ejemplo.com',
  SMTP_USER: 'usuario',
  SMTP_PASSWORD: 'clave-secreta',
  EMAIL_REMITENTE: 'reservas@campamento.test',
  EMAIL_AVISOS_PERSONAL: 'personal1@campamento.test, personal2@campamento.test',
};

const CAMPAMENTO = {
  CAMPAMENTO_NOMBRE: 'Campamento de Prueba',
  CAMPAMENTO_TELEFONO: '+53 5555 5555',
  CAMPAMENTO_EMAIL: 'info@campamento.test',
};

/** Transporte simulado: guarda los mensajes en vez de enviarlos. */
class TransporteSimulado implements TransporteCorreo {
  readonly enviados: MensajeCorreo[] = [];
  enviar = jest.fn((mensaje: MensajeCorreo) => {
    this.enviados.push(mensaje);
    return Promise.resolve();
  });
}

describe('NotificacionesService', () => {
  let db: BaseDePrueba;
  let transporte: TransporteSimulado;
  let notificaciones: NotificacionesService;
  let reservaciones: ReservacionesService;
  let publico: PublicoService;

  const preparar = async (env: Record<string, string> = SMTP) => {
    fijarHoy('2027-01-01');
    jest.spyOn(Logger.prototype, 'log').mockImplementation();
    db = await crearBaseDePrueba(CAMPAMENTO);
    transporte = new TransporteSimulado();
    const config = resolverConfiguracionCorreo(env);
    notificaciones = new NotificacionesService(
      config,
      config.activo ? transporte : null,
      configuracionDePrueba(CAMPAMENTO),
    );
    reservaciones = new ReservacionesService(
      db.dataSource,
      db.historial,
      db.configuracion,
      notificaciones,
    );
    publico = new PublicoService(
      db.dataSource,
      reservaciones,
      db.configuracion,
      new VerificadorCaptchaNulo(),
      notificaciones,
    );
  };

  const enviados = async () => {
    await notificaciones.esperarEnvios();
    return transporte.enviados;
  };

  const solicitarPublica = (extra: Record<string, unknown> = {}) =>
    publico.solicitar(
      solicitud('2027-03-01', '2027-03-04', {
        nombreIglesia: 'Iglesia Bautista',
        nombreContacto: 'Ana',
        emailContacto: 'ana@iglesia.test',
        observaciones: 'Llegamos tarde',
        ...extra,
      }),
      '203.0.113.7',
    );

  afterEach(async () => {
    await notificaciones?.esperarEnvios();
    await db?.cerrar();
    jest.useRealTimers();
    jest.restoreAllMocks();
  });

  it('sin configuración no envía nada y lo avisa una sola vez al arrancar', async () => {
    await preparar({});
    const aviso = jest.spyOn(Logger.prototype, 'warn').mockImplementation();
    notificaciones.onModuleInit();
    expect(aviso).toHaveBeenCalledWith(
      expect.stringContaining('Correo desactivado'),
    );

    const { codigo } = await solicitarPublica();
    const id = Number(codigo.slice(4));
    await reservaciones.aprobar(id, {});
    await reservaciones.cancelar(id, 'Motivo');

    expect(notificaciones.activo).toBe(false);
    expect(await enviados()).toHaveLength(0);
  });

  it('al arrancar con configuración no registra la contraseña', async () => {
    await preparar();
    const log = jest.spyOn(Logger.prototype, 'log').mockImplementation();
    notificaciones.onModuleInit();
    expect(log).toHaveBeenCalledWith(
      expect.stringContaining('smtp.ejemplo.com:587'),
    );
    for (const [mensaje] of log.mock.calls) {
      expect(String(mensaje)).not.toContain('clave-secreta');
    }
  });

  it('solicitud pública: acuse a la iglesia y aviso al personal', async () => {
    await preparar();
    const { codigo } = await solicitarPublica();

    const [iglesia, personal] = await enviados();
    expect(iglesia.para).toEqual(['ana@iglesia.test']);
    expect(iglesia.asunto).toBe(
      `Campamento de Prueba: hemos recibido tu solicitud ${codigo}`,
    );
    expect(iglesia.responderA).toBe('info@campamento.test');
    expect(iglesia.texto).toContain('Hola, Ana:');
    expect(iglesia.texto).toContain('Entrada: 01/03/2027');
    expect(iglesia.texto).toContain('Salida: 04/03/2027');
    expect(iglesia.texto).toContain('Teléfono: +53 5555 5555');
    expect(iglesia.html).toContain('Campamento de Prueba');

    expect(personal.para).toEqual([
      'personal1@campamento.test',
      'personal2@campamento.test',
    ]);
    expect(personal.asunto).toContain(`Nueva solicitud ${codigo}`);
    expect(personal.texto).toContain('Email: ana@iglesia.test');
    expect(personal.texto).toContain('Observaciones: Llegamos tarde');
  });

  it('sin email de la iglesia solo avisa al personal', async () => {
    await preparar();
    const { codigo } = await solicitarPublica({ emailContacto: undefined });
    const id = Number(codigo.slice(4));
    await reservaciones.aprobar(id, {});
    await reservaciones.cancelar(id, 'Ya no vienen');

    const mensajes = await enviados();
    expect(mensajes).toHaveLength(1);
    expect(mensajes[0].para).toEqual([
      'personal1@campamento.test',
      'personal2@campamento.test',
    ]);
    expect(mensajes[0].texto).toContain('Email: (no indicado)');
  });

  it('sin EMAIL_AVISOS_PERSONAL solo escribe a la iglesia', async () => {
    await preparar({ ...SMTP, EMAIL_AVISOS_PERSONAL: '' });
    await solicitarPublica();
    const mensajes = await enviados();
    expect(mensajes.map((m) => m.para)).toEqual([['ana@iglesia.test']]);
  });

  it('una reserva creada por el personal no envía acuse de recibo', async () => {
    await preparar();
    await reservaciones.create(
      solicitud('2027-03-01', '2027-03-04', { emailContacto: 'a@b.test' }),
    );
    expect(await enviados()).toHaveLength(0);
  });

  it('aprobada: avisa a la iglesia y a las pendientes rechazadas con el motivo', async () => {
    await preparar();
    const r1 = await reservaciones.create(
      solicitud('2027-03-01', '2027-03-04', { emailContacto: 'uno@test.org' }),
    );
    const r2 = await reservaciones.create(
      solicitud('2027-03-02', '2027-03-05', { emailContacto: 'dos@test.org' }),
    );
    const r3 = await reservaciones.create(
      solicitud('2027-03-03', '2027-03-06', { emailContacto: 'tres@test.org' }),
    );
    await reservaciones.aprobar(r1.id, {
      rechazarIds: [r2.id],
      motivoRechazo: 'Fechas asignadas a otra iglesia',
    });

    const mensajes = await enviados();
    expect(mensajes.map((m) => m.para[0]).sort()).toEqual([
      'dos@test.org',
      'uno@test.org',
    ]);
    const aprobada = mensajes.find((m) => m.para[0] === 'uno@test.org')!;
    expect(aprobada.asunto).toContain('SOL-000001 está aprobada');
    const rechazada = mensajes.find((m) => m.para[0] === 'dos@test.org')!;
    expect(rechazada.asunto).toContain('no ha sido aprobada');
    expect(rechazada.texto).toContain(
      'Motivo: Fechas asignadas a otra iglesia',
    );
    // La que queda pendiente y bloqueada no recibe nada.
    expect(mensajes.some((m) => m.para[0] === 'tres@test.org')).toBe(false);
    expect(r3.id).toBeDefined();
  });

  it('rechazada y cancelada incluyen el motivo en texto y HTML', async () => {
    await preparar();
    const r1 = await reservaciones.create(
      solicitud('2027-03-01', '2027-03-04', { emailContacto: 'uno@test.org' }),
    );
    const r2 = await reservaciones.create(
      solicitud('2027-04-01', '2027-04-04', { emailContacto: 'dos@test.org' }),
    );
    await reservaciones.rechazar(r1.id, 'Capacidad <insuficiente>');
    await reservaciones.aprobar(r2.id, {});
    await reservaciones.cancelar(r2.id, 'Mantenimiento del campamento');

    const [rechazo, aprobado, cancelado] = await enviados();
    expect(rechazo.para).toEqual(['uno@test.org']);
    expect(rechazo.texto).toContain('Motivo: Capacidad <insuficiente>');
    expect(rechazo.html).toContain('Capacidad &lt;insuficiente&gt;');
    expect(rechazo.html).not.toContain('<insuficiente>');
    expect(aprobado.asunto).toContain('aprobada');
    expect(cancelado.para).toEqual(['dos@test.org']);
    expect(cancelado.asunto).toContain('ha sido cancelada');
    expect(cancelado.texto).toContain('Motivo: Mantenimiento del campamento');
    expect(cancelado.html).toContain('Mantenimiento del campamento');
  });

  it('finalizar no envía correo', async () => {
    await preparar();
    const r = await reservaciones.create(
      solicitud('2027-01-01', '2027-01-03', { emailContacto: 'a@test.org' }),
    );
    await reservaciones.aprobar(r.id, {});
    await reservaciones.finalizar(r.id);
    expect((await enviados()).map((m) => m.asunto)).toEqual([
      expect.stringContaining('aprobada'),
    ]);
  });

  it('un error de envío no rompe la operación: solo queda en el log', async () => {
    await preparar();
    const error = jest.spyOn(Logger.prototype, 'error').mockImplementation();
    transporte.enviar.mockRejectedValue(new Error('Conexión rechazada'));

    const respuesta = await solicitarPublica();
    expect(respuesta.estado).toBe('pendiente');
    const r = await reservaciones.rechazar(
      Number(respuesta.codigo.slice(4)),
      'No hay sitio',
    );
    expect(r.estado).toBe('R');

    await notificaciones.esperarEnvios();
    expect(transporte.enviar).toHaveBeenCalledTimes(3);
    expect(error).toHaveBeenCalledTimes(3);
    expect(error).toHaveBeenCalledWith(
      expect.stringContaining('Conexión rechazada'),
    );
  });

  it('no retrasa la operación: responde aunque el servidor no conteste', async () => {
    await preparar();
    let liberar: () => void = () => undefined;
    transporte.enviar.mockImplementation(
      () => new Promise<void>((resolve) => (liberar = resolve)),
    );

    const r = await reservaciones.create(
      solicitud('2027-03-01', '2027-03-04', { emailContacto: 'a@test.org' }),
    );
    // Todavía no se ha intentado enviar: se hace después de responder.
    const aprobacion = await reservaciones.aprobar(r.id, {});
    expect(aprobacion.reserva.estado).toBe('A');
    expect(transporte.enviar).not.toHaveBeenCalled();

    await new Promise((resolve) => setImmediate(resolve));
    expect(transporte.enviar).toHaveBeenCalledTimes(1);
    liberar();
  });
});

describe('CorreoModule', () => {
  const compilar = (env: Record<string, string>) => {
    @Global()
    @Module({
      providers: [
        {
          provide: ConfigService,
          useValue: { get: (clave: string) => env[clave] },
        },
        {
          provide: ConfiguracionCampamentoService,
          useValue: configuracionDePrueba(),
        },
      ],
      exports: [ConfigService, ConfiguracionCampamentoService],
    })
    class EntornoFalso {}
    return Test.createTestingModule({ imports: [EntornoFalso, CorreoModule] });
  };

  afterEach(() => jest.restoreAllMocks());

  it('sin SMTP_HOST arranca desactivado', async () => {
    jest.spyOn(Logger.prototype, 'log').mockImplementation();
    jest.spyOn(Logger.prototype, 'warn').mockImplementation();
    const modulo = await compilar({}).compile();
    expect(modulo.get(TRANSPORTE_CORREO)).toBeNull();
    expect(modulo.get(NotificacionesService).activo).toBe(false);
  });

  it('con SMTP_HOST y la configuración completa usa el transporte SMTP', async () => {
    jest.spyOn(Logger.prototype, 'log').mockImplementation();
    const modulo = await compilar(SMTP).compile();
    expect(modulo.get(TRANSPORTE_CORREO)).not.toBeNull();
    expect(modulo.get(NotificacionesService).activo).toBe(true);
  });

  it('con SMTP_HOST pero sin remitente no arranca', async () => {
    await expect(
      compilar({ ...SMTP, EMAIL_REMITENTE: '' }).compile(),
    ).rejects.toThrow(/falta EMAIL_REMITENTE/);
  });
});
