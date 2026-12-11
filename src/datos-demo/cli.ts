import { Logger } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { AppModule } from '../app.module';
import { DatosDemoService } from './datos-demo.service';

/**
 * `pnpm datos:demo` (o `node dist/datos-demo/cli` en el contenedor): carga los
 * datos de demostración si la base está vacía, sin levantar el servidor HTTP.
 * Usa la misma configuración que la app (.env, DATABASE_URL, DB_*...).
 */
async function main(): Promise<void> {
  // La carga se lanza aquí abajo: que no la repita también el arranque.
  process.env.DATOS_DEMO = 'false';
  const app = await NestFactory.createApplicationContext(AppModule);
  try {
    await app.get(DatosDemoService).cargar();
  } finally {
    await app.close();
  }
}

main().catch((error: unknown) => {
  new Logger('DatosDemo').error(
    `No se pudieron cargar los datos de demostración: ${(error as Error).message}`,
    (error as Error).stack,
  );
  process.exit(1);
});
