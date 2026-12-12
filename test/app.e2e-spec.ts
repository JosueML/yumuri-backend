import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import request from 'supertest';
import { App } from 'supertest/types';
import { AppModule } from './../src/app.module';

// Base de datos y credenciales propias del test: nunca toca data/dev.sqlite.
// La configuración se lee al compilar el módulo, después de fijar estas variables.
const carpeta = mkdtempSync(join(tmpdir(), 'yumuri-e2e-'));
process.env.DB_FILE = join(carpeta, 'e2e.sqlite');
process.env.JWT_SECRET = 'secreto-solo-para-el-test-e2e-1234567890';
process.env.ADMIN_EMAIL = 'admin@e2e.local';
process.env.ADMIN_PASSWORD = 'Clave-e2e-1234';
process.env.CAMPAMENTO_NOMBRE = 'Campamento E2E';
// Límite bajo para comprobar el 429 sin hacer muchas peticiones.
process.env.PUBLICO_SOLICITUDES_LIMITE = '3';

describe('App (e2e)', () => {
  let app: INestApplication<App>;
  let token: string;

  beforeAll(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleFixture.createNestApplication();
    app.useGlobalPipes(
      new ValidationPipe({
        whitelist: true,
        forbidNonWhitelisted: true,
        transform: true,
        transformOptions: { enableImplicitConversion: true },
        stopAtFirstError: true,
      }),
    );
    await app.init();

    const login = await request(app.getHttpServer())
      .post('/auth/login')
      .send({ email: 'admin@e2e.local', password: 'Clave-e2e-1234' })
      .expect(200);
    token = (login.body as { access_token: string }).access_token;
  });

  afterAll(async () => {
    await app?.close();
    rmSync(carpeta, { recursive: true, force: true });
  });

  it('/ (GET) es público', () => {
    return request(app.getHttpServer()).get('/').expect(200);
  });

  it('/reservaciones exige sesión', () => {
    return request(app.getHttpServer()).get('/reservaciones').expect(401);
  });

  it('/reservaciones (POST) rechaza tipos inválidos', () => {
    return request(app.getHttpServer())
      .post('/reservaciones')
      .set('Authorization', `Bearer ${token}`)
      .send({
        nombreIglesia: 'Iglesia Test',
        nombreContacto: 'Pastor Test',
        telefonoContacto: '+50300000000',
        fechaInicio: '2030-10-10',
        fechaFin: '2030-10-15',
        cantPersonas: 'abc',
      })
      .expect(400);
  });

  it('/reservaciones (POST) ya no acepta el estado', () => {
    return request(app.getHttpServer())
      .post('/reservaciones')
      .set('Authorization', `Bearer ${token}`)
      .send({
        nombreIglesia: 'Iglesia Test',
        nombreContacto: 'Pastor Test',
        telefonoContacto: '+50300000000',
        fechaInicio: '2030-10-10',
        fechaFin: '2030-10-15',
        cantPersonas: 80,
        estado: 'A',
      })
      .expect(400);
  });

  it('crea una solicitud y la aprueba', async () => {
    const creada = await request(app.getHttpServer())
      .post('/reservaciones')
      .set('Authorization', `Bearer ${token}`)
      .send({
        nombreIglesia: 'Iglesia Test',
        nombreContacto: 'Pastor Test',
        telefonoContacto: '+50300000000',
        fechaInicio: '2030-10-10',
        fechaFin: '2030-10-15',
        cantPersonas: 80,
      })
      .expect(201);
    const id = (creada.body as { id: number }).id;

    const aprobada = await request(app.getHttpServer())
      .post(`/reservaciones/${id}/aprobar`)
      .set('Authorization', `Bearer ${token}`)
      .expect(200);
    expect(aprobada.body).toMatchObject({ reserva: { estado: 'A' } });
  });

  describe('endpoints públicos', () => {
    const solicitudPublica = (extra: Record<string, unknown> = {}) => ({
      nombreIglesia: 'Iglesia Pública',
      nombreContacto: 'Ana Pública',
      telefonoContacto: '+5355555555',
      fechaInicio: '2031-05-10',
      fechaFin: '2031-05-12',
      cantPersonas: 90,
      ...extra,
    });

    it('GET /publico/configuracion funciona sin token', async () => {
      const res = await request(app.getHttpServer())
        .get('/publico/configuracion')
        .expect(200);
      expect(res.body).toMatchObject({
        campamento: { nombre: 'Campamento E2E' },
        personasMinimas: 80,
        solicitudPublicaHabilitada: true,
        disponibilidadPublica: true,
        coincidencias: { modo: 'permitir' },
        captcha: { activo: false, proveedor: null, clavePublica: null },
      });
    });

    it('GET /publico/disponibilidad funciona sin token y valida la consulta', async () => {
      const res = await request(app.getHttpServer())
        .get('/publico/disponibilidad')
        .query({ fechaInicio: '2031-01-01', fechaFin: '2031-01-05' })
        .expect(200);
      expect(res.body).toMatchObject({ disponible: true, diasOcupados: [] });
      await request(app.getHttpServer())
        .get('/publico/disponibilidad')
        .query({ fechaInicio: 'mañana', fechaFin: '2031-01-05' })
        .expect(400);
    });

    it('GET /publico/calendario funciona sin token y valida el mes', async () => {
      await request(app.getHttpServer())
        .get('/publico/calendario')
        .query({ mes: '2031-05' })
        .expect(200);
      await request(app.getHttpServer())
        .get('/publico/calendario')
        .query({ mes: '2031-13' })
        .expect(400);
    });

    it('GET /publico/catalogo funciona sin token', async () => {
      const res = await request(app.getHttpServer())
        .get('/publico/catalogo')
        .expect(200);
      expect(res.body).toMatchObject({ habitaciones: [], comidas: [] });
    });

    it('POST /publico/solicitudes crea una solicitud pendiente sin token', async () => {
      const res = await request(app.getHttpServer())
        .post('/publico/solicitudes')
        .send(solicitudPublica())
        .expect(201);
      const body = res.body as { codigo: string; estado: string };
      expect(body).toMatchObject({
        estado: 'pendiente',
        fechaInicio: '2031-05-10',
        disponibilidad: { fechasLibres: true },
      });
      expect(JSON.stringify(body)).not.toContain('Iglesia Pública');

      // El personal la ve como una reserva P más.
      const id = Number(body.codigo.replace('SOL-', ''));
      const interna = await request(app.getHttpServer())
        .get(`/reservaciones/${id}`)
        .set('Authorization', `Bearer ${token}`)
        .expect(200);
      expect(interna.body).toMatchObject({
        estado: 'P',
        nombreIglesia: 'Iglesia Pública',
      });
      const historial = await request(app.getHttpServer())
        .get(`/reservaciones/${id}/historial`)
        .set('Authorization', `Bearer ${token}`)
        .expect(200);
      expect(historial.body).toContainEqual(
        expect.objectContaining({
          accion: 'crear',
          motivo: 'Solicitud pública',
          ip: expect.any(String) as string,
        }),
      );
    });

    it('POST /publico/solicitudes rechaza campos desconocidos como el estado', () => {
      return request(app.getHttpServer())
        .post('/publico/solicitudes')
        .send(solicitudPublica({ estado: 'A' }))
        .expect(400);
    });

    it('el campo trampa responde 201 pero no guarda nada', async () => {
      const antes = await request(app.getHttpServer())
        .get('/reservaciones')
        .set('Authorization', `Bearer ${token}`)
        .expect(200);
      await request(app.getHttpServer())
        .post('/publico/solicitudes')
        .send(solicitudPublica({ sitioWeb: 'https://spam.example' }))
        .expect(201);
      const despues = await request(app.getHttpServer())
        .get('/reservaciones')
        .set('Authorization', `Bearer ${token}`)
        .expect(200);
      expect((despues.body as unknown[]).length).toBe(
        (antes.body as unknown[]).length,
      );
    });

    it('el resto de rutas sigue pidiendo sesión', async () => {
      for (const ruta of [
        '/reservaciones',
        '/habitaciones',
        '/comidas',
        '/usuarios',
        '/historial',
        '/auth/me',
      ]) {
        await request(app.getHttpServer()).get(ruta).expect(401);
      }
      await request(app.getHttpServer())
        .post('/reservaciones')
        .send(solicitudPublica())
        .expect(401);
    });

    it('limita las solicitudes por IP (PUBLICO_SOLICITUDES_LIMITE)', async () => {
      // Ya se hicieron 3 peticiones a POST /publico/solicitudes en este archivo.
      const res = await request(app.getHttpServer())
        .post('/publico/solicitudes')
        .send(
          solicitudPublica({
            fechaInicio: '2031-06-10',
            fechaFin: '2031-06-12',
          }),
        )
        .expect(429);
      expect(res.headers['retry-after']).toBeDefined();
    });
  });
});
