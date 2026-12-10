import { Logger, Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { ThrottlerModule } from '@nestjs/throttler';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import { AuditoriaModule } from './auditoria/auditoria.module';
import { Auditoria } from './auditoria/auditoria.entity';
import { AuthModule } from './auth/auth.module';
import { User } from './auth/entities/user.entity';
import { Comida } from './comidas/entities/comida.entity';
import { ComidasModule } from './comidas/comidas.module';
import { Habitacione } from './habitaciones/entities/habitacione.entity';
import { HabitacionesModule } from './habitaciones/habitaciones.module';
import { Reservacione } from './reservaciones/entities/reservacione.entity';
import { ReservacionesModule } from './reservaciones/reservaciones.module';
import configuration from './config/configuration';
import { resolveDbSynchronize } from './config/runtime-options';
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
        const common = {
          entities: [Comida, Habitacione, Reservacione, User, Auditoria],
          synchronize,
          logging: false,
        };
        const isSqlite =
          dbType === 'sqlite' ||
          dbType === 'sqljs' ||
          dbType === 'better-sqlite3';

        if (!isSqlite) {
          return {
            type: 'postgres',
            host: configService.get<string>('DB_HOST', 'localhost'),
            port: configService.get<number>('DB_PORT', 5432),
            username: configService.get<string>('DB_USERNAME', 'postgres'),
            password: configService.get<string>('DB_PASSWORD', 'postgres'),
            database: configService.get<string>('DB_NAME', 'campamento'),
            ...common,
            ssl:
              configService.get<string>('DB_SSL') === 'true'
                ? { rejectUnauthorized: false }
                : false,
          };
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
    AuthModule,
    AuditoriaModule,
    ComidasModule,
    HabitacionesModule,
    ReservacionesModule,
    UsuariosModule,
  ],
  controllers: [AppController],
  providers: [AppService],
})
export class AppModule {}
