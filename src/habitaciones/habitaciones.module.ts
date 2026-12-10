import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Reservacione } from '../reservaciones/entities/reservacione.entity';
import { HabitacionesController } from './habitaciones.controller';
import { HabitacionesService } from './habitaciones.service';
import { Habitacione } from './entities/habitacione.entity';

@Module({
  imports: [TypeOrmModule.forFeature([Habitacione, Reservacione])],
  controllers: [HabitacionesController],
  providers: [HabitacionesService],
  exports: [HabitacionesService],
})
export class HabitacionesModule {}
