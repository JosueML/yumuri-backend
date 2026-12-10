import { Global, Module } from '@nestjs/common';
import { APP_INTERCEPTOR } from '@nestjs/core';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ContextoInterceptor } from './contexto.interceptor';
import { HistorialCambio } from './historial-cambio.entity';
import { HistorialController } from './historial.controller';
import { HistorialService } from './historial.service';

@Global()
@Module({
  imports: [TypeOrmModule.forFeature([HistorialCambio])],
  controllers: [HistorialController],
  providers: [
    HistorialService,
    { provide: APP_INTERCEPTOR, useClass: ContextoInterceptor },
  ],
  exports: [HistorialService],
})
export class HistorialModule {}
