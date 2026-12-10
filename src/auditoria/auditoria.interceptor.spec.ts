import { CallHandler, ExecutionContext } from '@nestjs/common';
import { lastValueFrom, of } from 'rxjs';
import { AuditoriaInterceptor } from './auditoria.interceptor';
import { AuditoriaService } from './auditoria.service';

describe('AuditoriaInterceptor', () => {
  it('debe registrar la acción del usuario autenticado', async () => {
    const registrar = jest.fn(() => Promise.resolve(undefined));
    const interceptor = new AuditoriaInterceptor({
      registrar,
    } as unknown as AuditoriaService);

    const context = {
      switchToHttp: () => ({
        getRequest: () => ({
          method: 'POST',
          path: '/reservaciones',
          user: { id: 7, email: 'admin@campamento.com', rol: 'admin' },
          body: { nombreIglesia: 'Iglesia Test' },
          query: { a: '1' },
          headers: { 'user-agent': 'jest' },
        }),
      }),
    } as ExecutionContext;

    const next: CallHandler = {
      handle: () => of({ ok: true }),
    };

    await interceptor.intercept(context, next).toPromise();

    expect(registrar).toHaveBeenCalledWith(
      expect.objectContaining({
        accion: 'POST /reservaciones',
        actorId: 7,
        actorEmail: 'admin@campamento.com',
        recurso: '/reservaciones',
      }),
    );
  });

  it('oculta contraseñas y tokens en el payload guardado', async () => {
    const registrar = jest.fn(() => Promise.resolve(undefined));
    const interceptor = new AuditoriaInterceptor({
      registrar,
    } as unknown as AuditoriaService);

    const context = {
      switchToHttp: () => ({
        getRequest: () => ({
          method: 'PATCH',
          path: '/auth/me/password',
          body: {
            passwordActual: 'vieja',
            passwordNueva: 'nueva',
            password: 'x',
            nombre: 'visible',
          },
          headers: {},
        }),
      }),
    } as ExecutionContext;

    await lastValueFrom(
      interceptor.intercept(context, { handle: () => of(null) }),
    );

    const [[registro]] = registrar.mock.calls as unknown as [
      [{ payload: Record<string, string> }],
    ];
    expect(registro.payload).toEqual({
      passwordActual: '[OCULTO]',
      passwordNueva: '[OCULTO]',
      password: '[OCULTO]',
      nombre: 'visible',
    });
  });
});
