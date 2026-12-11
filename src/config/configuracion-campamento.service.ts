import { Global, Injectable, Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  CampamentoYaml,
  ConfiguracionCampamento,
  resolverConfiguracionCampamento,
  VARIABLES_CAMPAMENTO,
} from './configuracion-campamento';

/**
 * Configuración general del campamento, tipada y validada una sola vez al
 * arrancar. Si alguna variable tiene un valor inválido, el constructor lanza
 * un error y la app no arranca.
 */
@Injectable()
export class ConfiguracionCampamentoService {
  readonly valores: Readonly<ConfiguracionCampamento>;

  constructor(configService: ConfigService) {
    const env = Object.fromEntries(
      VARIABLES_CAMPAMENTO.map((nombre) => [
        nombre,
        configService.get<string>(nombre),
      ]),
    );
    const yaml = configService.get<CampamentoYaml>('campamento') ?? {};
    this.valores = Object.freeze(resolverConfiguracionCampamento(env, yaml));
  }

  get coincidencias() {
    return this.valores.coincidencias;
  }
}

@Global()
@Module({
  providers: [ConfiguracionCampamentoService],
  exports: [ConfiguracionCampamentoService],
})
export class ConfiguracionCampamentoModule {}
