import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import * as yaml from 'js-yaml';

const YAML_CONFIG_FILENAME = 'config.yaml';

function loadYamlConfig(): Record<string, any> {
  const candidates = [
    join(process.cwd(), 'src', 'config', YAML_CONFIG_FILENAME),
    join(process.cwd(), 'dist', 'config', YAML_CONFIG_FILENAME),
    join(__dirname, YAML_CONFIG_FILENAME),
  ];

  for (const candidate of candidates) {
    if (existsSync(candidate)) {
      const raw = readFileSync(candidate, 'utf8');
      const parsed = yaml.load(raw) as Record<string, any>;
      return parsed ?? {};
    }
  }

  return {};
}

export default () => {
  const baseConfig = loadYamlConfig();

  return {
    ...baseConfig,
    nodeEnv: process.env.NODE_ENV ?? 'development',
    database: {
      type:
        process.env.DB_TYPE ??
        (process.env.NODE_ENV === 'production' ? 'postgres' : 'sqlite'),
      // Si está definida, tiene prioridad sobre host, puerto, usuario, contraseña y base.
      url: process.env.DATABASE_URL || undefined,
      host: process.env.DB_HOST ?? 'localhost',
      port: Number(process.env.DB_PORT ?? 5432),
      username: process.env.DB_USERNAME ?? 'postgres',
      password: process.env.DB_PASSWORD ?? 'postgres',
      database: process.env.DB_NAME ?? 'campamento',
      file: process.env.DB_FILE ?? './data/dev.sqlite',
      ssl: process.env.DB_SSL === 'true',
    },
  };
};
