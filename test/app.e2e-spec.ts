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
});
