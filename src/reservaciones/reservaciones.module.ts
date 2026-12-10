import { Module } from '@nestjs/common';
import { PreciosReservaService } from './precios-reserva.service';
import { ReservacionesController } from './reservaciones.controller';
import { ReservacionesService } from './reservaciones.service';

@Module({
  controllers: [ReservacionesController],
  providers: [ReservacionesService, PreciosReservaService],
  exports: [ReservacionesService, PreciosReservaService],
})
export class ReservacionesModule {}
