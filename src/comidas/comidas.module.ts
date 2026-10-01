import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ComidasController } from './comidas.controller';
import { ComidasService } from './comidas.service';
import { Comida } from './entities/comida.entity';

@Module({
  imports: [TypeOrmModule.forFeature([Comida])],
  controllers: [ComidasController],
  providers: [ComidasService],
  exports: [ComidasService],
})
export class ComidasModule {}
