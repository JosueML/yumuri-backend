import {
  isProduction,
  parseBoolean,
  parseOriginList,
  resolveCorsOptions,
  resolveDbMigrationsRun,
  resolveDbSynchronize,
  resolveSwaggerEnabled,
} from './runtime-options';

describe('runtime-options', () => {
  describe('isProduction', () => {
    it('solo es true con NODE_ENV=production', () => {
      expect(isProduction({ NODE_ENV: 'production' })).toBe(true);
      expect(isProduction({ NODE_ENV: ' Production ' })).toBe(true);
      expect(isProduction({ NODE_ENV: 'development' })).toBe(false);
      expect(isProduction({})).toBe(false);
    });
  });

  describe('parseBoolean', () => {
    it('usa el valor por defecto si la variable falta o está vacía', () => {
      expect(parseBoolean('X', undefined, true)).toBe(true);
      expect(parseBoolean('X', '', false)).toBe(false);
      expect(parseBoolean('X', '   ', true)).toBe(true);
    });

    it('reconoce valores verdaderos y falsos', () => {
      for (const v of ['true', 'TRUE', '1', 'yes', 'si', 'on']) {
        expect(parseBoolean('X', v, false)).toBe(true);
      }
      for (const v of ['false', 'False', '0', 'no', 'off']) {
        expect(parseBoolean('X', v, true)).toBe(false);
      }
    });

    it('lanza un error con un valor no reconocido', () => {
      expect(() => parseBoolean('SWAGGER_ENABLED', 'quizas', true)).toThrow(
        /SWAGGER_ENABLED/,
      );
    });
  });

  describe('parseOriginList', () => {
    it('separa por comas, recorta y quita vacíos, barras finales y duplicados', () => {
      expect(
        parseOriginList(
          ' https://a.com/ ,https://b.com,, https://a.com ,http://localhost:5173',
        ),
      ).toEqual(['https://a.com', 'https://b.com', 'http://localhost:5173']);
    });

    it('devuelve una lista vacía si no hay valor', () => {
      expect(parseOriginList(undefined)).toEqual([]);
      expect(parseOriginList(' , ')).toEqual([]);
    });
  });

  describe('resolveCorsOptions', () => {
    it('con lista explícita permite solo esos orígenes y credenciales', () => {
      for (const NODE_ENV of ['development', 'production']) {
        expect(
          resolveCorsOptions({
            NODE_ENV,
            CORS_ORIGINS: 'https://app.com,https://admin.app.com',
          }),
        ).toEqual({
          origin: ['https://app.com', 'https://admin.app.com'],
          credentials: true,
        });
      }
    });

    it('sin lista en desarrollo permite cualquier origen sin credenciales', () => {
      expect(resolveCorsOptions({ NODE_ENV: 'development' })).toEqual({
        origin: true,
        credentials: false,
      });
      expect(resolveCorsOptions({})).toEqual({
        origin: true,
        credentials: false,
      });
    });

    it('sin lista en producción no permite ninguno y avisa', () => {
      const result = resolveCorsOptions({
        NODE_ENV: 'production',
        CORS_ORIGINS: ' ',
      });
      expect(result.origin).toBe(false);
      expect(result.credentials).toBe(false);
      expect(result.warning).toMatch(/CORS_ORIGINS/);
    });
  });

  describe('resolveSwaggerEnabled', () => {
    it('por defecto activo en desarrollo e inactivo en producción', () => {
      expect(resolveSwaggerEnabled({})).toBe(true);
      expect(resolveSwaggerEnabled({ NODE_ENV: 'production' })).toBe(false);
    });

    it('respeta SWAGGER_ENABLED explícito', () => {
      expect(
        resolveSwaggerEnabled({
          NODE_ENV: 'production',
          SWAGGER_ENABLED: 'true',
        }),
      ).toBe(true);
      expect(resolveSwaggerEnabled({ SWAGGER_ENABLED: 'false' })).toBe(false);
    });
  });

  describe('resolveDbSynchronize', () => {
    it('por defecto true en desarrollo y false en producción', () => {
      expect(resolveDbSynchronize({})).toEqual({ synchronize: true });
      expect(resolveDbSynchronize({ NODE_ENV: 'production' })).toEqual({
        synchronize: false,
      });
    });

    it('permite desactivarlo en desarrollo sin aviso', () => {
      expect(resolveDbSynchronize({ DB_SYNCHRONIZE: 'false' })).toEqual({
        synchronize: false,
      });
    });

    it('avisa si se activa en producción', () => {
      const result = resolveDbSynchronize({
        NODE_ENV: 'production',
        DB_SYNCHRONIZE: 'true',
      });
      expect(result.synchronize).toBe(true);
      expect(result.warning).toMatch(/DB_SYNCHRONIZE/);
    });
  });
});

describe('resolveDbMigrationsRun', () => {
  it('aplica migraciones por defecto cuando synchronize está desactivado', () => {
    expect(resolveDbMigrationsRun({}, false)).toBe(true);
  });

  it('no aplica migraciones por defecto cuando synchronize está activo', () => {
    expect(resolveDbMigrationsRun({}, true)).toBe(false);
  });

  it('permite desactivarlas explícitamente', () => {
    expect(resolveDbMigrationsRun({ DB_MIGRATIONS_RUN: 'false' }, false)).toBe(
      false,
    );
  });

  it('rechaza activar migraciones y synchronize a la vez', () => {
    expect(() =>
      resolveDbMigrationsRun({ DB_MIGRATIONS_RUN: 'true' }, true),
    ).toThrow('no pueden estar activos a la vez');
  });
});
