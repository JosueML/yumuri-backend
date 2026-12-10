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

  it('con ts-node carga migraciones .ts (nunca .d.ts)', () => {
    expect(MIGRATIONS_GLOB).toMatch(/migrations[\\/]\*\.ts$/);
  });
});
