import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import { Comida } from './comidas/entities/comida.entity';
import { ComidasModule } from './comidas/comidas.module';
import { Habitacione } from './habitaciones/entities/habitacione.entity';
import { HabitacionesModule } from './habitaciones/habitaciones.module';
import { Reservacione } from './reservaciones/entities/reservacione.entity';
import { ReservacionesModule } from './reservaciones/reservaciones.module';
import configuration from './config/configuration';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      load: [configuration],
      envFilePath: ['.env', '.env.local'],
    }),
    TypeOrmModule.forRootAsync({
      imports: [ConfigModule],
      inject: [ConfigService],
      useFactory: (configService: ConfigService) => {
        const dbType =
          configService.get<string>('DB_TYPE', 'sqlite')?.toLowerCase() ||
          'sqlite';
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
            entities: [Comida, Habitacione, Reservacione],
            synchronize: true,
            logging: false,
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
            entities: [Comida, Habitacione, Reservacione],
            synchronize: true,
            logging: false,
          };
        }

        return {
          type: 'sqljs',
          autoSave: true,
          location: configService.get<string>('DB_FILE', './data/dev.sqlite'),
          entities: [Comida, Habitacione, Reservacione],
          synchronize: true,
          logging: false,
        };
      },
    }),
    ComidasModule,
    HabitacionesModule,
    ReservacionesModule,
  ],
  controllers: [AppController],
  providers: [AppService],
})
export class AppModule {}
