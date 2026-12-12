import { Logger, Type, ValidationPipe } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import { ThrottlerModule } from '@nestjs/throttler';
import { TypeOrmModule } from '@nestjs/typeorm';
import request from 'supertest';
import { DataSource } from 'typeorm';
import { AuthModule } from '../auth/auth.module';
import { ENTITIES, SUBSCRIBERS } from '../database/entities';

export const ADMIN_DE_PRUEBA = {
  email: 'admin@prueba.local',
  password: 'Clave-admin-1234',
};

/**
 * App de Nest con la autenticación real (JWT, guards globales de roles y
 * límites de peticiones) sobre una base SQLite en memoria. El admin inicial
 * (`ADMIN_DE_PRUEBA`) se crea al arrancar. `config` añade valores a
 * ConfigService. La validación es la misma que en main.ts. Nunca toca
 * data/dev.sqlite.
 */
export async function crearAppDePrueba(
  modulos: Type[] = [],
  config: Record<string, unknown> = {},
) {
  Logger.overrideLogger(false);
  const module = await Test.createTestingModule({
    imports: [
      ConfigModule.forRoot({
        isGlobal: true,
        ignoreEnvFile: true,
        load: [
          () => ({
            JWT_SECRET: 'secreto-solo-para-las-pruebas-1234567890',
            ADMIN_EMAIL: ADMIN_DE_PRUEBA.email,
            ADMIN_PASSWORD: ADMIN_DE_PRUEBA.password,
            ...config,
          }),
        ],
      }),
      ThrottlerModule.forRoot([{ name: 'default', ttl: 60_000, limit: 100 }]),
      TypeOrmModule.forRoot({
        type: 'sqljs',
        entities: ENTITIES,
        subscribers: SUBSCRIBERS,
        synchronize: true,
        logging: false,
      }),
      AuthModule,
      ...modulos,
    ],
  }).compile();

  const app = module.createNestApplication<NestExpressApplication>({
    logger: false,
  });
  // El throttler identifica al cliente por req.ip: así cada prueba puede
  // usar su propia IP con X-Forwarded-For.
  app.set('trust proxy', true);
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

  let ip = '198.51.100.1';
  let pruebas = 1;

  /** Peticiones HTTP desde la IP actual. */
  const http = () => {
    const servidor = request(app.getHttpServer());
    const desde =
      (metodo: 'get' | 'post' | 'patch' | 'delete') => (url: string) =>
        servidor[metodo](url).set('X-Forwarded-For', ip);
    return {
      get: desde('get'),
      post: desde('post'),
      patch: desde('patch'),
      delete: desde('delete'),
    };
  };

  return {
    app,
    dataSource: app.get(DataSource),
    http,
    /** Pasa a otra IP, para que los límites de peticiones empiecen de cero. */
    nuevaIp: () => {
      pruebas += 1;
      ip = `198.51.${Math.floor(pruebas / 250)}.${pruebas % 250}`;
    },
    /** Inicia sesión y devuelve el token. */
    login: async (email: string, password: string) => {
      const respuesta = await http()
        .post('/auth/login')
        .send({ email, password })
        .expect(200);
      return (respuesta.body as { access_token: string }).access_token;
    },
    cerrar: async () => {
      await app.close();
      Logger.overrideLogger(true);
    },
  };
}

export type AppDePrueba = Awaited<ReturnType<typeof crearAppDePrueba>>;
