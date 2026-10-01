import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { App } from 'supertest/types';
import { AppModule } from './../src/app.module';

describe('AppController (e2e)', () => {
  let app: INestApplication<App>;

  beforeEach(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleFixture.createNestApplication();
    await app.init();
  });

  it('/ (GET)', () => {
    return request(app.getHttpServer())
      .get('/')
      .expect(200)
      .expect('Hello World!');
  });

  it('/reservaciones (POST) debe rechazar tipos inválidos', () => {
    return request(app.getHttpServer())
      .post('/reservaciones')
      .send({
        nombreIglesia: 'Iglesia Test',
        nombreContacto: 'Pastor Test',
        telefonoContacto: '+50300000000',
        fechaInicio: '2026-10-10',
        fechaFin: '2026-10-15',
        cantPersonas: 'abc',
        estado: 'P',
      })
      .expect(400);
  });

  afterEach(async () => {
    await app.close();
  });
});
