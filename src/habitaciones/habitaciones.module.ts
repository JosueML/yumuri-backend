import { Module } from '@nestjs/common';
import { ReservacionesModule } from '../reservaciones/reservaciones.module';
import { HabitacionesController } from './habitaciones.controller';
import { HabitacionesService } from './habitaciones.service';

@Module({
  imports: [ReservacionesModule],
  controllers: [HabitacionesController],
  providers: [HabitacionesService],
  exports: [HabitacionesService],
})
export class HabitacionesModule {}
