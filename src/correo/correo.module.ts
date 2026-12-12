import { Global, Module, OnApplicationShutdown } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  ConfiguracionCorreo,
  resolverConfiguracionCorreo,
  VARIABLES_CORREO,
} from './configuracion-correo';
import {
  CONFIGURACION_CORREO,
  NotificacionesService,
} from './notificaciones.service';
import { TRANSPORTE_CORREO, TransporteSmtp } from './transporte-correo';

/**
 * Envío de correos por SMTP. Se valida al arrancar: sin `SMTP_HOST` queda
 * desactivado; con una configuración incompleta la app no arranca.
 */
@Global()
@Module({
  providers: [
    {
      provide: CONFIGURACION_CORREO,
      inject: [ConfigService],
      useFactory: (configService: ConfigService): ConfiguracionCorreo =>
        resolverConfiguracionCorreo(
          Object.fromEntries(
            VARIABLES_CORREO.map((nombre) => [
              nombre,
              configService.get<string>(nombre),
            ]),
          ),
        ),
    },
    {
      provide: TRANSPORTE_CORREO,
      inject: [CONFIGURACION_CORREO],
      useFactory: (config: ConfiguracionCorreo) =>
        config.activo ? new TransporteSmtp(config) : null,
    },
    NotificacionesService,
  ],
  exports: [NotificacionesService],
})
export class CorreoModule implements OnApplicationShutdown {
  constructor(private readonly notificaciones: NotificacionesService) {}

  /** Da unos segundos a los correos en curso antes de cerrar. */
  async onApplicationShutdown(): Promise<void> {
    await Promise.race([
      this.notificaciones.esperarEnvios(),
      new Promise((resolve) => setTimeout(resolve, 5_000).unref()),
    ]);
  }
}
