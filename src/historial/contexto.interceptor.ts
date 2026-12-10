import {
  CallHandler,
  ExecutionContext,
  Injectable,
  NestInterceptor,
} from '@nestjs/common';
import { Observable } from 'rxjs';
import type { UsuarioAutenticado } from '../auth/decorators/current-user.decorator';
import { conContexto } from './contexto';

/**
 * Guarda el usuario autenticado en el contexto de la petición para que el
 * historial sepa quién hizo cada cambio. Corre después de los guards, cuando
 * `req.user` ya está resuelto.
 */
@Injectable()
export class ContextoInterceptor implements NestInterceptor {
  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    const req = context
      .switchToHttp()
      .getRequest<{ user?: UsuarioAutenticado }>();
    const contexto = { actorId: req.user?.id, actorEmail: req.user?.email };

    return new Observable((subscriber) =>
      conContexto(contexto, () => next.handle().subscribe(subscriber)),
    );
  }
}
