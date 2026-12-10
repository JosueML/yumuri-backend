import { createParamDecorator, ExecutionContext } from '@nestjs/common';

export interface UsuarioAutenticado {
  id: number;
  email: string;
  nombre?: string;
  rol: string;
}

export const CurrentUser = createParamDecorator(
  (_data: unknown, ctx: ExecutionContext): UsuarioAutenticado | undefined => {
    const request = ctx
      .switchToHttp()
      .getRequest<{ user?: UsuarioAutenticado }>();
    return request.user;
  },
);
