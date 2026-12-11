import { ENTITIES } from './entities';
import { buildPostgresOptions, MIGRATIONS_GLOB } from './postgres-options';

describe('buildPostgresOptions', () => {
  it('usa valores por defecto razonables', () => {
    const options = buildPostgresOptions({});

    expect(options).toMatchObject({
      type: 'postgres',
      host: 'localhost',
      port: 5432,
      database: 'campamento',
      ssl: false,
      migrationsTableName: 'migraciones',
    });
    expect(options.entities).toBe(ENTITIES);
    expect(options.migrations).toEqual([MIGRATIONS_GLOB]);
  });

  it('lee la conexión de las variables y aplica los overrides', () => {
    const options = buildPostgresOptions(
      {
        DB_HOST: 'db',
        DB_PORT: '6543',
        DB_USERNAME: 'app',
        DB_PASSWORD: 'secreto',
        DB_NAME: 'yumuri',
        DB_SSL: 'true',
      },
      { synchronize: false, migrationsRun: true },
    );

    expect(options).toMatchObject({
      host: 'db',
      port: 6543,
      username: 'app',
      password: 'secreto',
      database: 'yumuri',
      ssl: { rejectUnauthorized: false },
      synchronize: false,
      migrationsRun: true,
    });
  });

  describe('con DATABASE_URL', () => {
    const URL_DOKPLOY =
      'postgresql://yumuri:S3cr3t0-Muy-Privado@yumuri-db-abc123:5432/yumuri';

    it('usa la URL e ignora DB_HOST, DB_PORT, DB_USERNAME, DB_PASSWORD y DB_NAME', () => {
      const options = buildPostgresOptions(
        {
          DATABASE_URL: URL_DOKPLOY,
          DB_HOST: 'otro-host',
          DB_PORT: '6543',
          DB_USERNAME: 'otro',
          DB_PASSWORD: 'otra',
          DB_NAME: 'otra',
        },
        { synchronize: false },
      );

      expect(options).toMatchObject({
        type: 'postgres',
        url: URL_DOKPLOY,
        ssl: false,
        synchronize: false,
        migrationsTableName: 'migraciones',
      });
      for (const key of ['host', 'port', 'username', 'password', 'database']) {
        expect(options).not.toHaveProperty(key);
      }
    });

    it('no mezcla los valores por defecto con la URL', () => {
      const options = buildPostgresOptions({ DATABASE_URL: URL_DOKPLOY });

      expect(options.url).toBe(URL_DOKPLOY);
      expect(options).not.toHaveProperty('host');
      expect(options).not.toHaveProperty('password');
    });

    it('acepta postgres:// y quita espacios alrededor', () => {
      const options = buildPostgresOptions({
        DATABASE_URL: '  postgres://app:clave@db/yumuri \n',
      });

      expect(options.url).toBe('postgres://app:clave@db/yumuri');
    });

    it('activa SSL con DB_SSL=true', () => {
      const options = buildPostgresOptions({
        DATABASE_URL: URL_DOKPLOY,
        DB_SSL: 'true',
      });

      expect(options.url).toBe(URL_DOKPLOY);
      expect(options.ssl).toEqual({ rejectUnauthorized: false });
    });

    it('vacía se trata como si no estuviera definida', () => {
      const options = buildPostgresOptions({
        DATABASE_URL: '  ',
        DB_HOST: 'db',
      });

      expect(options).not.toHaveProperty('url');
      expect(options.host).toBe('db');
    });

    it.each([
      ['mysql://yumuri:S3cr3t0-Muy-Privado@db:3306/yumuri', 'postgres://'],
      ['yumuri:S3cr3t0-Muy-Privado@db:5432/yumuri', 'postgres://'],
      ['host=db password=S3cr3t0-Muy-Privado', 'no es una URL'],
      ['postgresql:///yumuri?password=S3cr3t0-Muy-Privado', 'falta el host'],
    ])('rechaza %s sin mostrar la contraseña', (url, motivo) => {
      let error: unknown;
      try {
        buildPostgresOptions({ DATABASE_URL: url });
      } catch (e) {
        error = e;
      }

      expect(error).toBeInstanceOf(Error);
      const message = (error as Error).message;
      expect(message).toMatch(/^DATABASE_URL no es válida/);
      expect(message).toContain(motivo);
      expect(message).not.toContain('S3cr3t0-Muy-Privado');
      expect(message).not.toContain(url);
    });
  });

  it('sin DATABASE_URL no define url', () => {
    expect(buildPostgresOptions({ DB_HOST: 'db' })).not.toHaveProperty('url');
  });

  it('con ts-node carga migraciones .ts (nunca .d.ts)', () => {
    expect(MIGRATIONS_GLOB).toMatch(/migrations[\\/]\*\.ts$/);
  });
});
