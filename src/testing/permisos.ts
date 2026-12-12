import { ExecutionContext, ForbiddenException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { IS_PUBLIC_KEY } from '../auth/decorators/public.decorator';
import { RolesGuard } from '../auth/guards/roles.guard';
import { ROLES, Rol } from '../auth/roles';

type Clase = abstract new (...args: never[]) => unknown;

const reflector = new Reflector();
const guard = new RolesGuard(reflector);

function contexto(clase: Clase, metodo: string, rol?: Rol): ExecutionContext {
  const prototipo = clase.prototype as Record<string, () => unknown>;
  if (typeof prototipo[metodo] !== 'function') {
    throw new Error(`${clase.name}.${metodo} no existe`);
  }
  return {
    getHandler: () => prototipo[metodo],
    getClass: () => clase,
    switchToHttp: () => ({
      getRequest: () => ({ user: rol ? { rol } : undefined }),
    }),
  } as unknown as ExecutionContext;
}

/** Si el RolesGuard real deja pasar a un usuario con ese rol. */
export function puedeAcceder(clase: Clase, metodo: string, rol: Rol): boolean {
  try {
    return guard.canActivate(contexto(clase, metodo, rol));
  } catch (error) {
    if (error instanceof ForbiddenException) return false;
    throw error;
  }
}

/** Roles que pueden usar una ruta, según los decoradores del controlador. */
export function rolesConAcceso(clase: Clase, metodo: string): Rol[] {
  return ROLES.filter((rol) => puedeAcceder(clase, metodo, rol));
}

/** Si la ruta está marcada con `@Public()` (no exige sesión). */
export function esPublica(clase: Clase, metodo: string): boolean {
  const c = contexto(clase, metodo);
  return (
    reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
      c.getHandler(),
      c.getClass(),
    ]) === true
  );
}
