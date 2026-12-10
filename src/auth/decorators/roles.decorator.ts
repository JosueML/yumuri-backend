import { SetMetadata } from '@nestjs/common';
import { Rol } from '../roles';

export const ROLES_KEY = 'roles';

/**
 * Restringe una ruta (o un controlador entero) a los roles indicados.
 * Las rutas sin @Roles() solo las puede usar un admin.
 */
export const Roles = (...roles: Rol[]) => SetMetadata(ROLES_KEY, roles);
