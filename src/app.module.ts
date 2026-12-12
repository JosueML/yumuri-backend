import { Logger, Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { ThrottlerModule } from '@nestjs/throttler';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import { AuditoriaModule } from './auditoria/auditoria.module';
import { AuthModule } from './auth/auth.module';
import { ComidasModule } from './comidas/comidas.module';
import { CorreoModule } from './correo/correo.module';
import { HealthController } from './health/health.controller';
import { HabitacionesModule } from './habitaciones/habitaciones.module';
import { ReservacionesModule } from './reservaciones/reservaciones.module';
import configuration from './config/configuration';
import { DatosDemoModule } from './datos-demo/datos-demo.module';
import { ConfiguracionCampamentoModule } from './config/configuracion-campamento.service';
import { PublicoModule } from './publico/publico.module';
import {
  resolveDbMigrationsRun,
  resolveDbSynchronize,
} from './config/runtime-options';
import { ENTITIES, SUBSCRIBERS } from './database/entities';
import { HistorialModule } from './historial/historial.module';
import { buildPostgresOptions } from './database/postgres-options';
import { UsuariosModule } from './usuarios/usuarios.module';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      load: [configuration],
      envFilePath: ['.env', '.env.local'],
    }),
    // Límite general por IP: 100 peticiones por minuto. El login tiene uno más estricto.
    ThrottlerModule.forRoot([{ name: 'default', ttl: 60_000, limit: 100 }]),
    TypeOrmModule.forRootAsync({
      imports: [ConfigModule],
      inject: [ConfigService],
      useFactory: (configService: ConfigService) => {
        const dbType =
          configService.get<string>('database.type') ??
          configService.get<string>('DB_TYPE') ??
          (configService.get<string>('nodeEnv') === 'production'
            ? 'postgres'
            : 'sqlite');
        const { synchronize, warning } = resolveDbSynchronize({
          NODE_ENV: configService.get<string>('NODE_ENV'),
          DB_SYNCHRONIZE: configService.get<string>('DB_SYNCHRONIZE'),
        });
        if (warning) {
          new Logger('TypeORM').warn(warning);
        }
        // Las migraciones son SQL de PostgreSQL; con SQLite se usa synchronize.
        const common = {
          entities: ENTITIES,
          subscribers: SUBSCRIBERS,
          synchronize,
          logging: false,
        };
        const isSqlite =
          dbType === 'sqlite' ||
          dbType === 'sqljs' ||
          dbType === 'better-sqlite3';

        if (!isSqlite) {
          const env = Object.fromEntries(
            [
              'DATABASE_URL',
              'DB_HOST',
              'DB_PORT',
              'DB_USERNAME',
              'DB_PASSWORD',
              'DB_NAME',
              'DB_SSL',
              'DB_MIGRATIONS_RUN',
            ].map((key) => [key, configService.get<string>(key)]),
          );
          return buildPostgresOptions(env, {
            synchronize,
            migrationsRun: resolveDbMigrationsRun(env, synchronize),
          });
        }

        if (dbType === 'better-sqlite3') {
          return {
            type: 'better-sqlite3',
            database: configService.get<string>('DB_FILE', './data/dev.sqlite'),
            ...common,
          };
        }

        return {
          type: 'sqljs',
          autoSave: true,
          location: configService.get<string>('DB_FILE', './data/dev.sqlite'),
          ...common,
        };
      },
    }),
    ConfiguracionCampamentoModule,
    CorreoModule,
    AuthModule,
    HistorialModule,
    AuditoriaModule,
    ComidasModule,
    HabitacionesModule,
    ReservacionesModule,
    UsuariosModule,
    PublicoModule,
    DatosDemoModule,
  ],
  controllers: [AppController, HealthController],
  providers: [AppService],
})
export class AppModule {}
