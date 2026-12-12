import { Injectable, Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { Test } from '@nestjs/testing';
import {
  ConfiguracionCampamentoModule,
  ConfiguracionCampamentoService,
} from './configuracion-campamento.service';
import { VARIABLES_CAMPAMENTO } from './configuracion-campamento';
import configuration from './configuration';

/**
 * Arranca un módulo de Nest como lo hace la app: ConfigModule global (sin
 * leer .env) más el módulo de configuración del campamento. `env` se aplica
 * a process.env solo durante la compilación y se restaura después.
 */
async function arrancar(
  env: Record<string, string> = {},
  yaml: Record<string, unknown> = {},
) {
  const anteriores = new Map(
    VARIABLES_CAMPAMENTO.map((nombre) => [nombre, process.env[nombre]]),
  );
  for (const nombre of VARIABLES_CAMPAMENTO) delete process.env[nombre];
  Object.assign(process.env, env);
  try {
    const module = await Test.createTestingModule({
      imports: [
        ConfigModule.forRoot({
          isGlobal: true,
          ignoreEnvFile: true,
          load: [() => yaml],
        }),
        ConfiguracionCampamentoModule,
      ],
    }).compile();
    return module.get(ConfiguracionCampamentoService);
  } finally {
    for (const [nombre, valor] of anteriores) {
      if (valor === undefined) delete process.env[nombre];
      else process.env[nombre] = valor;
    }
  }
}

describe('ConfiguracionCampamentoService', () => {
  describe('al arrancar la app', () => {
    it('sin variables arranca con los valores por defecto', async () => {
      const servicio = await arrancar();
      expect(servicio.valores).toMatchObject({
        nombre: 'Campamento Yumuri',
        coincidencias: 'permitir',
        solicitudPublicaHabilitada: true,
        disponibilidadPublica: true,
        preciosPublicos: true,
        captchaProveedor: null,
      });
      expect(servicio.coincidencias).toBe('permitir');
    });

    it('combina las variables de entorno con la sección campamento del YAML', async () => {
      const servicio = await arrancar(
        {
          CAMPAMENTO_NOMBRE: 'Campamento Env',
          RESERVAS_COINCIDENCIAS: 'BLOQUEAR_APROBADAS',
          PRECIOS_PUBLICOS: 'false',
          PUBLICO_CONSULTAS_LIMITE: '10',
        },
        {
          campamento: {
            nombre: 'Campamento YAML',
            direccion: 'Calle 1',
            capacidadMaximaTotal: 120,
          },
        },
      );
      expect(servicio.valores).toMatchObject({
        nombre: 'Campamento Env',
        direccion: 'Calle 1',
        capacidadMaximaTotal: 120,
        coincidencias: 'bloquear_aprobadas',
        preciosPublicos: false,
        limites: { consultas: { limite: 10, ventanaMs: 60_000 } },
      });
    });

    it('arranca con el config.yaml real del repositorio', async () => {
      const servicio = await arrancar({}, configuration());
      expect(servicio.valores.nombre).toEqual(expect.any(String));
      expect(servicio.valores.nombre.length).toBeGreaterThan(0);
    });

    it.each([
      ['RESERVAS_COINCIDENCIAS', 'a veces'],
      ['SOLICITUD_PUBLICA_HABILITADA', 'quizas'],
      ['DISPONIBILIDAD_PUBLICA', '2'],
      ['PRECIOS_PUBLICOS', 'tal vez'],
      ['CAPTCHA_PROVEEDOR', 'proveedor-inexistente'],
      ['PUBLICO_SOLICITUDES_LIMITE', '0'],
      ['PUBLICO_SOLICITUDES_VENTANA_MINUTOS', '1.5'],
      ['PUBLICO_CONSULTAS_LIMITE', '-3'],
      ['PUBLICO_CONSULTAS_VENTANA_MINUTOS', 'diez'],
    ])('no arranca si %s=%p y nombra la variable', async (nombre, valor) => {
      await expect(arrancar({ [nombre]: valor })).rejects.toThrow(nombre);
    });

    it('no arranca si capacidadMaximaTotal del YAML no es válida', async () => {
      await expect(
        arrancar({}, { campamento: { capacidadMaximaTotal: 0 } }),
      ).rejects.toThrow(/capacidadMaximaTotal/);
    });

    it('es global: otros módulos lo reciben sin importarlo', async () => {
      @Injectable()
      class Consumidor {
        constructor(readonly configuracion: ConfiguracionCampamentoService) {}
      }
      @Module({ providers: [Consumidor] })
      class OtroModulo {}

      const module = await Test.createTestingModule({
        imports: [
          ConfigModule.forRoot({ ignoreEnvFile: true, isGlobal: true }),
          ConfiguracionCampamentoModule,
          OtroModulo,
        ],
      }).compile();

      expect(module.get(Consumidor).configuracion).toBe(
        module.get(ConfiguracionCampamentoService),
      );
    });
  });

  describe('valores', () => {
    const conConfig = (valores: Record<string, unknown>) =>
      new ConfiguracionCampamentoService({
        get: (clave: string) => valores[clave],
      } as unknown as ConfigService);

    it('se calculan una sola vez y no se pueden modificar', () => {
      const get = jest.fn().mockReturnValue(undefined);
      const servicio = new ConfiguracionCampamentoService({
        get,
      } as unknown as ConfigService);
      const llamadas = get.mock.calls.length;

      void servicio.valores;
      void servicio.coincidencias;

      expect(get.mock.calls.length).toBe(llamadas);
      expect(Object.isFrozen(servicio.valores)).toBe(true);
      expect(() => {
        (servicio.valores as { nombre: string }).nombre = 'Otro';
      }).toThrow(TypeError);
    });

    it('solo lee las variables del campamento y la sección campamento', () => {
      const get = jest.fn().mockReturnValue(undefined);
      new ConfiguracionCampamentoService({ get } as unknown as ConfigService);

      const claves = get.mock.calls.map(([clave]) => clave as string);
      expect(claves.sort()).toEqual(
        [...VARIABLES_CAMPAMENTO, 'campamento'].sort(),
      );
    });

    it('trata una sección campamento ausente como vacía', () => {
      expect(conConfig({ campamento: undefined }).valores.nombre).toBe(
        'Campamento Yumuri',
      );
    });
  });
});
