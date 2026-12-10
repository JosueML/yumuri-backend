import { ExecutionContext, ForbiddenException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { AuditoriaController } from '../../auditoria/auditoria.controller';
import { UsuariosController } from '../../usuarios/usuarios.controller';
import { AuthController } from '../auth.controller';
import { ComidasController } from '../../comidas/comidas.controller';
import { HabitacionesController } from '../../habitaciones/habitaciones.controller';
import { ReservacionesController } from '../../reservaciones/reservaciones.controller';
import { Rol } from '../roles';
import { RolesGuard } from './roles.guard';

type Clase = abstract new (...args: never[]) => unknown;

function contexto(clase: Clase, metodo: string, rol?: Rol): ExecutionContext {
  const prototipo = clase.prototype as Record<string, () => unknown>;
  return {
    getHandler: () => prototipo[metodo],
    getClass: () => clase,
    switchToHttp: () => ({
      getRequest: () => ({ user: rol ? { rol } : undefined }),
    }),
  } as unknown as ExecutionContext;
}

describe('RolesGuard', () => {
  const guard = new RolesGuard(new Reflector());

  const puede = (clase: Clase, metodo: string, rol: Rol): boolean => {
    try {
      return guard.canActivate(contexto(clase, metodo, rol));
    } catch (error) {
      if (error instanceof ForbiddenException) return false;
      throw error;
    }
  };

  // Matriz de permisos esperada: [controlador, método, admin, staff, viewer]
  const matriz: Array<[Clase, string, boolean, boolean, boolean]> = [
    [ComidasController, 'findAll', true, true, true],
    [ComidasController, 'findOne', true, true, true],
    [ComidasController, 'create', true, false, false],
    [ComidasController, 'update', true, false, false],
    [ComidasController, 'remove', true, false, false],
    [HabitacionesController, 'findAll', true, true, true],
    [HabitacionesController, 'findOne', true, true, true],
    [HabitacionesController, 'create', true, false, false],
    [HabitacionesController, 'update', true, false, false],
    [HabitacionesController, 'remove', true, false, false],
    [ReservacionesController, 'findAll', true, true, true],
    [ReservacionesController, 'findOne', true, true, true],
    [ReservacionesController, 'create', true, true, false],
    [ReservacionesController, 'update', true, true, false],
    [ReservacionesController, 'remove', true, false, false],
    [AuditoriaController, 'findAll', true, false, false],
    [UsuariosController, 'findAll', true, false, false],
    [UsuariosController, 'findOne', true, false, false],
    [UsuariosController, 'create', true, false, false],
    [UsuariosController, 'update', true, false, false],
    [UsuariosController, 'remove', true, false, false],
    [AuthController, 'me', true, true, true],
    [AuthController, 'changePassword', true, true, true],
    [AuthController, 'login', true, true, true],
  ];

  it.each(matriz)(
    '%p.%s → admin:%p staff:%p viewer:%p',
    (clase, metodo, admin, staff, viewer) => {
      expect(puede(clase, metodo, 'admin')).toBe(admin);
      expect(puede(clase, metodo, 'staff')).toBe(staff);
      expect(puede(clase, metodo, 'viewer')).toBe(viewer);
    },
  );

  it('deniega si la petición no tiene usuario', () => {
    expect(() =>
      guard.canActivate(contexto(ComidasController, 'findAll')),
    ).toThrow(ForbiddenException);
  });

  it('una ruta sin @Roles() queda solo para admin', () => {
    class SinRoles {
      accion() {}
    }
    expect(puede(SinRoles, 'accion', 'admin')).toBe(true);
    expect(puede(SinRoles, 'accion', 'staff')).toBe(false);
  });
});
