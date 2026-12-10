import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Reservacione } from '../reservaciones/entities/reservacione.entity';
import { ComidasController } from './comidas.controller';
import { ComidasService } from './comidas.service';
import { Comida } from './entities/comida.entity';

@Module({
  imports: [TypeOrmModule.forFeature([Comida, Reservacione])],
  controllers: [ComidasController],
  providers: [ComidasService],
  exports: [ComidasService],
})
export class ComidasModule {}
