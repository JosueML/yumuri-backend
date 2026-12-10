import { Module } from '@nestjs/common';
import { ReservacionesModule } from '../reservaciones/reservaciones.module';
import { ComidasController } from './comidas.controller';
import { ComidasService } from './comidas.service';

@Module({
  imports: [ReservacionesModule],
  controllers: [ComidasController],
  providers: [ComidasService],
  exports: [ComidasService],
})
export class ComidasModule {}
