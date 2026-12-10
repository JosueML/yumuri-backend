import {
  CallHandler,
  ExecutionContext,
  Injectable,
  NestInterceptor,
} from '@nestjs/common';
import { Observable } from 'rxjs';
import { concatMap } from 'rxjs/operators';
import type { UsuarioAutenticado } from '../auth/decorators/current-user.decorator';
import { AuditoriaService } from './auditoria.service';

interface PeticionAuditada {
  method?: string;
  path?: string;
  originalUrl?: string;
  body?: Record<string, unknown>;
  user?: UsuarioAutenticado;
  ip?: string;
  headers?: Record<string, string | undefined>;
}

/** Campos que nunca deben guardarse en la auditoría. */
const CAMPOS_SENSIBLES = [
  'password',
  'passwordActual',
  'passwordNueva',
  'passwordHash',
  'token',
  'access_token',
];

@Injectable()
export class AuditoriaInterceptor implements NestInterceptor {
  constructor(private readonly auditoriaService: AuditoriaService) {}

  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    const req = context.switchToHttp().getRequest<PeticionAuditada>();
    const user = req.user;

    return next.handle().pipe(
      concatMap(async (response: unknown) => {
        const method = req.method ?? 'UNKNOWN';
        const path = req.path ?? req.originalUrl ?? 'unknown';
        const payload = req.body ? { ...req.body } : undefined;
        if (payload) {
          for (const campo of CAMPOS_SENSIBLES) {
            if (campo in payload) payload[campo] = '[OCULTO]';
          }
        }

        await this.auditoriaService.registrar({
          accion: `${method} ${path}`,
          recurso: path,
          payload,
          actorId: user?.id,
          actorEmail: user?.email,
          actorRol: user?.rol,
          // req.ip ya respeta TRUST_PROXY; leer x-forwarded-for a mano permitiría falsificarla.
          ip: req.ip,
          userAgent: req.headers?.['user-agent'],
        });

        return response;
      }),
    );
  }
}
