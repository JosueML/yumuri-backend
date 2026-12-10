import * as bcrypt from 'bcryptjs';
import { createHash } from 'node:crypto';

const BCRYPT_ROUNDS = 12;

/** bcrypt solo usa los primeros 72 bytes; por eso limitamos la longitud en los DTOs. */
export const PASSWORD_MIN = 8;
export const PASSWORD_MAX = 72;

export function hashPassword(password: string): Promise<string> {
  return bcrypt.hash(password, BCRYPT_ROUNDS);
}

/** Hashes heredados (SHA-256 sin sal) que conviene migrar a bcrypt. */
export function isLegacyHash(passwordHash: string): boolean {
  return passwordHash.startsWith('SHA-256:');
}

export async function verifyPassword(
  password: string,
  passwordHash: string,
): Promise<boolean> {
  if (passwordHash.startsWith('$2')) {
    return bcrypt.compare(password, passwordHash);
  }

  if (isLegacyHash(passwordHash)) {
    const shaHash = createHash('sha256').update(password).digest('hex');
    return passwordHash === `SHA-256:${shaHash}`;
  }

  return false;
}
