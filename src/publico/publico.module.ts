import { Module } from '@nestjs/common';
import { ConfiguracionCampamentoService } from '../config/configuracion-campamento.service';
import { ReservacionesModule } from '../reservaciones/reservaciones.module';
import {
  crearVerificadorCaptcha,
  VERIFICADOR_CAPTCHA,
} from './captcha/verificador-captcha';
import { PublicoController } from './publico.controller';
import { PublicoService } from './publico.service';

@Module({
  imports: [ReservacionesModule],
  controllers: [PublicoController],
  providers: [
    PublicoService,
    {
      provide: VERIFICADOR_CAPTCHA,
      inject: [ConfiguracionCampamentoService],
      useFactory: (configuracion: ConfiguracionCampamentoService) =>
        crearVerificadorCaptcha(configuracion.valores.captchaProveedor),
    },
  ],
})
export class PublicoModule {}
