import { Logger, ValidationPipe } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { NestFactory } from '@nestjs/core';
import { NestExpressApplication } from '@nestjs/platform-express';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import helmet from 'helmet';
import { AppModule } from './app.module';
import {
  EnvVars,
  isProduction,
  resolveCorsOptions,
  resolveSwaggerEnabled,
} from './config/runtime-options';

async function bootstrap() {
  const app = await NestFactory.create<NestExpressApplication>(AppModule);
  const logger = new Logger('Bootstrap');
  const configService = app.get(ConfigService);
  const env: EnvVars = {
    NODE_ENV: configService.get<string>('NODE_ENV'),
    CORS_ORIGINS: configService.get<string>('CORS_ORIGINS'),
    SWAGGER_ENABLED: configService.get<string>('SWAGGER_ENABLED'),
  };

  // Detrás de un proxy (Nginx, Render, Railway...) hay que confiar en él para que
  // req.ip sea la IP real del cliente; si no, todos comparten el mismo límite.
  if (process.env.TRUST_PROXY) {
    const trustProxy = Number(process.env.TRUST_PROXY);
    app.set(
      'trust proxy',
      Number.isNaN(trustProxy) ? process.env.TRUST_PROXY : trustProxy,
    );
  }

  // Cabeceras de seguridad. La CSP por defecto de helmet ya permite lo que
  // necesitan Swagger UI (scripts propios, estilos inline, imágenes data:) y la
  // página de inicio (<style> inline). Solo se quita upgrade-insecure-requests
  // fuera de producción para que /docs funcione por http en la red local.
  app.use(
    helmet({
      contentSecurityPolicy: {
        directives: {
          upgradeInsecureRequests: isProduction(env) ? [] : null,
        },
      },
    }),
  );

  const cors = resolveCorsOptions(env);
  if (cors.warning) {
    logger.warn(cors.warning);
  }
  app.enableCors({ origin: cors.origin, credentials: cors.credentials });

  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
      transformOptions: { enableImplicitConversion: true },
      stopAtFirstError: true,
    }),
  );

  if (resolveSwaggerEnabled(env)) {
    const config = new DocumentBuilder()
      .setTitle('Yumuri Campamento API')
      .setDescription(
        'API para gestionar comidas, habitaciones y reservas del campamento.',
      )
      .setVersion('1.0.0')
      .addTag('campamento')
      .addBearerAuth()
      .build();

    const document = SwaggerModule.createDocument(app, config);
    SwaggerModule.setup('docs', app, document, {
      customSiteTitle: 'Yumuri Campamento API Docs',
      swaggerOptions: {
        persistAuthorization: true,
      },
    });
  }

  await app.listen(process.env.PORT ?? 3000);
}

void bootstrap();
