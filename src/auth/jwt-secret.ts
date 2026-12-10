import { ConfigService } from '@nestjs/config';

/**
 * Lee JWT_SECRET desde ConfigService (que ya cargó el .env) y falla al
 * arrancar si no está definido, para no firmar tokens con un secreto vacío.
 */
export function getJwtSecret(configService: ConfigService): string {
  const secret = configService.get<string>('JWT_SECRET');
  if (!secret) {
    throw new Error('JWT_SECRET debe estar configurado en el .env');
  }
  return secret;
}
