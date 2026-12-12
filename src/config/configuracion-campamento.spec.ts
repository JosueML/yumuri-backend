import { configuracionDePrueba } from '../testing/base-de-prueba';
import { resolverConfiguracionCampamento } from './configuracion-campamento';

describe('resolverConfiguracionCampamento', () => {
  const yaml = {
    nombre: 'Campamento del YAML',
    direccion: 'Calle YAML',
    telefono: '+53 1111',
    email: 'yaml@campamento.local',
  };

  it('sin variables usa config.yaml y los valores por defecto', () => {
    const c = resolverConfiguracionCampamento({}, yaml);
    expect(c).toMatchObject({
      nombre: 'Campamento del YAML',
      direccion: 'Calle YAML',
      telefono: '+53 1111',
      email: 'yaml@campamento.local',
      personasMinimas: 80,
      capacidadMaximaTotal: null,
      coincidencias: 'permitir',
      solicitudPublicaHabilitada: true,
      disponibilidadPublica: true,
      preciosPublicos: true,
      captcha: null,
      limites: {
        solicitudes: { limite: 5, ventanaMs: 60 * 60_000 },
        consultas: { limite: 60, ventanaMs: 60_000 },
      },
    });
  });

  it('sin YAML ni variables tiene un nombre por defecto y contacto vacío', () => {
    expect(resolverConfiguracionCampamento({})).toMatchObject({
      nombre: 'Campamento Yumuri',
      direccion: null,
      telefono: null,
      email: null,
    });
  });

  it('las variables de entorno tienen prioridad sobre el YAML', () => {
    const c = resolverConfiguracionCampamento(
      {
        CAMPAMENTO_NOMBRE: ' Campamento Env ',
        CAMPAMENTO_DIRECCION: 'Calle Env',
        CAMPAMENTO_TELEFONO: '+53 2222',
        CAMPAMENTO_EMAIL: 'env@campamento.local',
      },
      yaml,
    );
    expect(c).toMatchObject({
      nombre: 'Campamento Env',
      direccion: 'Calle Env',
      telefono: '+53 2222',
      email: 'env@campamento.local',
    });
  });

  it('una variable vacía no pisa el YAML', () => {
    expect(
      resolverConfiguracionCampamento({ CAMPAMENTO_NOMBRE: '  ' }, yaml).nombre,
    ).toBe('Campamento del YAML');
  });

  it('lee los tres modos de coincidencias sin importar mayúsculas', () => {
    for (const modo of ['permitir', 'bloquear_aprobadas', 'bloquear_todas']) {
      expect(
        resolverConfiguracionCampamento({
          RESERVAS_COINCIDENCIAS: ` ${modo.toUpperCase()} `,
        }).coincidencias,
      ).toBe(modo);
    }
  });

  it('un modo de coincidencias inválido impide arrancar y explica el error', () => {
    expect(() =>
      resolverConfiguracionCampamento({ RESERVAS_COINCIDENCIAS: 'bloquear' }),
    ).toThrow(
      /RESERVAS_COINCIDENCIAS.*"bloquear".*permitir, bloquear_aprobadas, bloquear_todas/,
    );
  });

  it('lee los interruptores booleanos y rechaza valores ambiguos', () => {
    const c = resolverConfiguracionCampamento({
      SOLICITUD_PUBLICA_HABILITADA: 'false',
      DISPONIBILIDAD_PUBLICA: '0',
      PRECIOS_PUBLICOS: 'no',
    });
    expect(c.solicitudPublicaHabilitada).toBe(false);
    expect(c.disponibilidadPublica).toBe(false);
    expect(c.preciosPublicos).toBe(false);
    expect(() =>
      resolverConfiguracionCampamento({ PRECIOS_PUBLICOS: 'quizas' }),
    ).toThrow(/PRECIOS_PUBLICOS/);
  });

  it('lee los límites por IP y rechaza valores no enteros o no positivos', () => {
    const c = resolverConfiguracionCampamento({
      PUBLICO_SOLICITUDES_LIMITE: '3',
      PUBLICO_SOLICITUDES_VENTANA_MINUTOS: '30',
      PUBLICO_CONSULTAS_LIMITE: '20',
      PUBLICO_CONSULTAS_VENTANA_MINUTOS: '2',
    });
    expect(c.limites).toEqual({
      solicitudes: { limite: 3, ventanaMs: 30 * 60_000 },
      consultas: { limite: 20, ventanaMs: 2 * 60_000 },
    });
    for (const valor of ['0', '-1', '2.5', 'cinco']) {
      expect(() =>
        resolverConfiguracionCampamento({ PUBLICO_SOLICITUDES_LIMITE: valor }),
      ).toThrow(/PUBLICO_SOLICITUDES_LIMITE/);
    }
  });

  describe('CAPTCHA', () => {
    const completo = {
      CAPTCHA_SECRETO: 'secreto-de-prueba',
      CAPTCHA_CLAVE_PUBLICA: 'clave-publica-de-prueba',
    };

    it('CAPTCHA_PROVEEDOR vacío desactiva el CAPTCHA aunque haya claves', () => {
      expect(
        resolverConfiguracionCampamento({ CAPTCHA_PROVEEDOR: '', ...completo })
          .captcha,
      ).toBeNull();
    });

    it.each(['turnstile', 'recaptcha', 'hcaptcha'])(
      'acepta %s con secreto y clave pública',
      (proveedor) => {
        expect(
          resolverConfiguracionCampamento({
            CAPTCHA_PROVEEDOR: ` ${proveedor.toUpperCase()} `,
            ...completo,
          }).captcha,
        ).toEqual({
          proveedor,
          secreto: 'secreto-de-prueba',
          clavePublica: 'clave-publica-de-prueba',
          puntuacionMinima: 0.5,
        });
      },
    );

    it('un proveedor desconocido impide arrancar', () => {
      expect(() =>
        resolverConfiguracionCampamento({
          CAPTCHA_PROVEEDOR: 'friendlycaptcha',
          ...completo,
        }),
      ).toThrow(
        /CAPTCHA_PROVEEDOR="friendlycaptcha" no está soportado.*turnstile, recaptcha, hcaptcha/,
      );
    });

    it('sin secreto o sin clave pública la app no arranca', () => {
      expect(() =>
        resolverConfiguracionCampamento({ CAPTCHA_PROVEEDOR: 'turnstile' }),
      ).toThrow(/necesita CAPTCHA_SECRETO y CAPTCHA_CLAVE_PUBLICA/);
      expect(() =>
        resolverConfiguracionCampamento({
          CAPTCHA_PROVEEDOR: 'recaptcha',
          CAPTCHA_SECRETO: 'secreto-de-prueba',
          CAPTCHA_CLAVE_PUBLICA: '  ',
        }),
      ).toThrow(/necesita CAPTCHA_CLAVE_PUBLICA\./);
      expect(() =>
        resolverConfiguracionCampamento({
          CAPTCHA_PROVEEDOR: 'hcaptcha',
          CAPTCHA_CLAVE_PUBLICA: 'clave-publica-de-prueba',
        }),
      ).toThrow(/necesita CAPTCHA_SECRETO\./);
    });

    it('el error no muestra el secreto', () => {
      let mensaje = '';
      try {
        resolverConfiguracionCampamento({
          CAPTCHA_PROVEEDOR: 'turnstile',
          CAPTCHA_SECRETO: 'secreto-de-prueba',
        });
      } catch (error) {
        mensaje = (error as Error).message;
      }
      expect(mensaje).toMatch(/CAPTCHA_CLAVE_PUBLICA/);
      expect(mensaje).not.toContain('secreto-de-prueba');
    });

    it('CAPTCHA_PUNTUACION_MINIMA es configurable entre 0 y 1', () => {
      expect(
        resolverConfiguracionCampamento({
          CAPTCHA_PROVEEDOR: 'recaptcha',
          ...completo,
          CAPTCHA_PUNTUACION_MINIMA: '0.7',
        }).captcha?.puntuacionMinima,
      ).toBe(0.7);
      for (const valor of ['-0.1', '1.5', 'alta']) {
        expect(() =>
          resolverConfiguracionCampamento({
            CAPTCHA_PROVEEDOR: 'recaptcha',
            ...completo,
            CAPTCHA_PUNTUACION_MINIMA: valor,
          }),
        ).toThrow(/CAPTCHA_PUNTUACION_MINIMA/);
      }
    });
  });

  it('valida capacidadMaximaTotal del YAML', () => {
    expect(
      resolverConfiguracionCampamento({}, { capacidadMaximaTotal: 150 })
        .capacidadMaximaTotal,
    ).toBe(150);
    expect(() =>
      resolverConfiguracionCampamento({}, { capacidadMaximaTotal: 'mucho' }),
    ).toThrow(/capacidadMaximaTotal/);
  });
});

describe('ConfiguracionCampamentoService', () => {
  it('lee las variables y la sección campamento desde ConfigService', () => {
    const servicio = configuracionDePrueba({
      CAMPAMENTO_NOMBRE: 'Campamento Env',
      RESERVAS_COINCIDENCIAS: 'bloquear_todas',
      campamento: { telefono: '+53 3333', capacidadMaximaTotal: 200 },
    });
    expect(servicio.coincidencias).toBe('bloquear_todas');
    expect(servicio.valores).toMatchObject({
      nombre: 'Campamento Env',
      telefono: '+53 3333',
      capacidadMaximaTotal: 200,
    });
    expect(Object.isFrozen(servicio.valores)).toBe(true);
  });

  it('falla al construirse con una configuración inválida', () => {
    expect(() =>
      configuracionDePrueba({ RESERVAS_COINCIDENCIAS: 'nada' }),
    ).toThrow(/RESERVAS_COINCIDENCIAS/);
  });
});
