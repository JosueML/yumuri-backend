import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { IS_PUBLIC_KEY } from '../decorators/public.decorator';
import { ROLES_KEY } from '../decorators/roles.decorator';
import { Rol, SOLO_ADMIN } from '../roles';

@Injectable()
export class RolesGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const targets = [context.getHandler(), context.getClass()];

    if (this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, targets)) {
      return true;
    }

    // Denegar por defecto: una ruta sin @Roles() queda solo para admin.
    const rolesPermitidos =
      this.reflector.getAllAndOverride<Rol[]>(ROLES_KEY, targets) ?? SOLO_ADMIN;

    const { user } = context
      .switchToHttp()
      .getRequest<{ user?: { rol?: Rol } }>();

    if (!user?.rol || !rolesPermitidos.includes(user.rol)) {
      throw new ForbiddenException(
        'No tienes permisos para realizar esta acción',
      );
    }

    return true;
  }
}
