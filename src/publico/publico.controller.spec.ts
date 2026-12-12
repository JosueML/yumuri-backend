import { Repository } from 'typeorm';
import { Comida } from '../comidas/entities/comida.entity';
import { ConfiguracionCampamentoModule } from '../config/configuracion-campamento.service';
import { Habitacione } from '../habitaciones/entities/habitacione.entity';
import { HistorialCambio } from '../historial/historial-cambio.entity';
import { HistorialModule } from '../historial/historial.module';
import { Reservacione } from '../reservaciones/entities/reservacione.entity';
import { ReservacionesService } from '../reservaciones/reservaciones.service';
import { AppDePrueba, crearAppDePrueba } from '../testing/app-de-prueba';
import { solicitud } from '../testing/base-de-prueba';
import { esPublica } from '../testing/permisos';
import { PublicoController } from './publico.controller';
import { PublicoModule } from './publico.module';

/** Datos privados que nunca deben aparecer en una respuesta pública. */
const PRIVADOS = {
  nombreIglesia: 'Iglesia Muy Privada',
  nombreContacto: 'Contacto Privado',
  telefonoContacto: '555-PRIVADO',
  emailContacto: 'privado@iglesia.org',
};

/**
 * PublicoController por HTTP, con la autenticación y los guards reales,
 * sobre una base SQLite en memoria con reservas privadas ya cargadas.
 */
describe('PublicoController (HTTP, base de datos en memoria)', () => {
  let prueba: AppDePrueba;
  let reservaciones: Repository<Reservacione>;
  let aprobadaId: number;
  let pendienteId: number;

  beforeAll(async () => {
    prueba = await crearAppDePrueba([
      ConfiguracionCampamentoModule,
      HistorialModule,
      PublicoModule,
    ]);
    const ds = prueba.dataSource;
    reservaciones = ds.getRepository(Reservacione);
    await ds.getRepository(Habitacione).save({
      nombre: 'Cabaña A',
      capacidadMax: 20,
      precioActual: 15,
    });
    await ds.getRepository(Comida).save({
      tipoMenu: 'D',
      numeroItem: 1,
      nombre: 'Desayuno',
      precioActual: 3,
    });

    const internas = prueba.app.get(ReservacionesService);
    const aprobada = await internas.create(
      solicitud('2031-03-10', '2031-03-13', PRIVADOS),
    );
    await internas.aprobar(aprobada.id, {});
    aprobadaId = aprobada.id;
    pendienteId = (
      await internas.create(solicitud('2031-03-20', '2031-03-22', PRIVADOS))
    ).id;
  });

  beforeEach(() => prueba.nuevaIp());

  afterAll(() => prueba.cerrar());

  const http = () => prueba.http();

  /**
   * Ni datos de contacto ni ids o códigos de las reservas ya existentes. El
   * catálogo sí lleva ids, pero de habitaciones y comidas.
   */
  const sinDatosDeOtrasReservas = (body: unknown, conIds = false) => {
    const json = JSON.stringify(body);
    for (const valor of Object.values(PRIVADOS)) {
      expect(json).not.toContain(valor);
    }
    expect(json).not.toMatch(
      /nombreIglesia|nombreContacto|telefonoContacto|emailContacto|reservacionId/,
    );
    for (const id of [aprobadaId, pendienteId]) {
      if (!conIds) expect(json).not.toMatch(new RegExp(`"id":${id}[,}]`));
      expect(json).not.toContain(`SOL-${String(id).padStart(6, '0')}`);
    }
  };

  describe('permisos', () => {
    it.each([
      'configuracion',
      'disponibilidad',
      'calendario',
      'catalogo',
      'solicitar',
    ])('%s es público', (metodo) => {
      expect(esPublica(PublicoController, metodo)).toBe(true);
    });

    it('funciona sin token y no exige sesión aunque el token sea inválido', async () => {
      await http().get('/publico/configuracion').expect(200);
      await http()
        .get('/publico/catalogo')
        .set('Authorization', 'Bearer token-invalido')
        .expect(200);
    });
  });

  describe('no expone datos de otras reservas', () => {
    it('GET /publico/disponibilidad solo devuelve días', async () => {
      const respuesta = await http()
        .get('/publico/disponibilidad')
        .query({ fechaInicio: '2031-03-01', fechaFin: '2031-03-31' })
        .expect(200);

      expect(respuesta.body).toMatchObject({
        disponible: false,
        diasOcupados: ['2031-03-10', '2031-03-11', '2031-03-12'],
      });
      sinDatosDeOtrasReservas(respuesta.body);
    });

    it('GET /publico/calendario solo devuelve días', async () => {
      const respuesta = await http()
        .get('/publico/calendario')
        .query({ mes: '2031-03' })
        .expect(200);

      expect(respuesta.body).toMatchObject({
        mes: '2031-03',
        diasOcupados: ['2031-03-10', '2031-03-11', '2031-03-12'],
      });
      sinDatosDeOtrasReservas(respuesta.body);
    });

    it('GET /publico/catalogo y /configuracion no incluyen reservas', async () => {
      const catalogo = await http().get('/publico/catalogo').expect(200);
      const configuracion = await http()
        .get('/publico/configuracion')
        .expect(200);

      expect(catalogo.body).toMatchObject({
        habitaciones: [{ nombre: 'Cabaña A' }],
        comidas: [{ nombre: 'Desayuno' }],
      });
      sinDatosDeOtrasReservas(catalogo.body, true);
      sinDatosDeOtrasReservas(configuracion.body);
    });

    it('POST /publico/solicitudes solo devuelve el código de la nueva solicitud', async () => {
      // Mismas fechas que la reserva aprobada: el aviso no dice de quién es.
      const respuesta = await http()
        .post('/publico/solicitudes')
        .send(solicitud('2031-03-11', '2031-03-12'))
        .expect(201);

      const body = respuesta.body as { codigo: string };
      expect(body).toMatchObject({
        estado: 'pendiente',
        disponibilidad: { fechasLibres: false },
      });
      expect(Object.keys(body).sort()).toEqual(
        [
          'cantPersonas',
          'codigo',
          'costosEstimados',
          'disponibilidad',
          'estado',
          'fechaFin',
          'fechaInicio',
          'mensaje',
        ].sort(),
      );
      sinDatosDeOtrasReservas(body);

      const id = Number(body.codigo.replace('SOL-', ''));
      await expect(
        reservaciones.findOneByOrFail({ id }),
      ).resolves.toMatchObject({
        estado: 'P',
        nombreIglesia: 'Iglesia de prueba',
      });
    });
  });

  describe('POST /publico/solicitudes', () => {
    it('no deja elegir el estado ni tocar otra reserva', async () => {
      const antes = await reservaciones.count();

      await http()
        .post('/publico/solicitudes')
        .send(solicitud('2031-04-01', '2031-04-03', { estado: 'A' }))
        .expect(400);
      await http()
        .post('/publico/solicitudes')
        .send(solicitud('2031-04-01', '2031-04-03', { id: aprobadaId }))
        .expect(400);

      await expect(reservaciones.count()).resolves.toBe(antes);
      await expect(
        reservaciones.findOneByOrFail({ id: aprobadaId }),
      ).resolves.toMatchObject({ estado: 'A', ...PRIVADOS });
    });

    it('registra la IP del cliente en el historial', async () => {
      prueba.nuevaIp();
      const respuesta = await http()
        .post('/publico/solicitudes')
        .set('X-Forwarded-For', '203.0.113.77')
        .send(solicitud('2031-04-05', '2031-04-07'))
        .expect(201);
      const id = Number((respuesta.body as { codigo: string }).codigo.slice(4));

      const historial = await prueba.dataSource
        .getRepository(HistorialCambio)
        .findOneByOrFail({ entidad: 'reservacion', entidadId: id });
      expect(historial).toMatchObject({
        accion: 'crear',
        motivo: 'Solicitud pública',
        ip: '203.0.113.77',
      });
    });

    it('con el campo trampa responde como un éxito pero no guarda nada', async () => {
      const antes = await reservaciones.count();

      const respuesta = await http()
        .post('/publico/solicitudes')
        .send(
          solicitud('2031-05-01', '2031-05-03', { sitioWeb: 'http://spam' }),
        )
        .expect(201);

      expect(respuesta.body).toMatchObject({ estado: 'pendiente' });
      await expect(reservaciones.count()).resolves.toBe(antes);
    });

    it('limita las solicitudes por IP', async () => {
      for (let i = 0; i < 5; i++) {
        await http()
          .post('/publico/solicitudes')
          .send(solicitud('2031-06-01', '2031-06-03'))
          .expect(201);
      }
      await http()
        .post('/publico/solicitudes')
        .send(solicitud('2031-06-01', '2031-06-03'))
        .expect(429);

      // Otra IP no se ve afectada.
      prueba.nuevaIp();
      await http()
        .post('/publico/solicitudes')
        .send(solicitud('2031-06-01', '2031-06-03'))
        .expect(201);
    });
  });

  describe('validación de consultas', () => {
    it('rechaza fechas y meses mal formados', async () => {
      await http()
        .get('/publico/disponibilidad')
        .query({ fechaInicio: '10/03/2031', fechaFin: '2031-03-12' })
        .expect(400);
      await http()
        .get('/publico/disponibilidad')
        .query({ fechaInicio: '2031-03-10' })
        .expect(400);
      await http()
        .get('/publico/calendario')
        .query({ mes: '2031-3' })
        .expect(400);
    });
  });
});
