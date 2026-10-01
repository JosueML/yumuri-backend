import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Comida } from '../comidas/entities/comida.entity';
import { Habitacione } from '../habitaciones/entities/habitacione.entity';
import { Reservacione } from './entities/reservacione.entity';
import { ReservacionesController } from './reservaciones.controller';
import { ReservacionesService } from './reservaciones.service';

@Module({
  imports: [TypeOrmModule.forFeature([Reservacione, Comida, Habitacione])],
  controllers: [ReservacionesController],
  providers: [ReservacionesService],
  exports: [ReservacionesService],
})
export class ReservacionesModule {}
