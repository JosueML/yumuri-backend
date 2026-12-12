import { Not, Repository } from 'typeorm';
import { User } from '../auth/entities/user.entity';
import { hashPassword } from '../auth/password';
import { Rol } from '../auth/roles';
import {
  ADMIN_DE_PRUEBA,
  AppDePrueba,
  crearAppDePrueba,
} from '../testing/app-de-prueba';
import { esPublica, rolesConAcceso } from '../testing/permisos';
import { UsuariosController } from './usuarios.controller';
import { UsuariosModule } from './usuarios.module';

const CLAVE = 'Clave-usuario-1234';

/**
 * UsuariosController con la autenticación y los guards reales sobre una
 * base SQLite en memoria. Siempre arranca con un único admin.
 */
describe('UsuariosController (HTTP, base de datos en memoria)', () => {
  let prueba: AppDePrueba;
  let usuarios: Repository<User>;
  let hash: string;
  let adminId: number;
  let tokenAdmin: string;

  beforeAll(async () => {
    hash = await hashPassword(CLAVE);
    prueba = await crearAppDePrueba([UsuariosModule]);
    usuarios = prueba.dataSource.getRepository(User);
    adminId = (await usuarios.findOneByOrFail({ email: ADMIN_DE_PRUEBA.email }))
      .id;
    tokenAdmin = await prueba.login(
      ADMIN_DE_PRUEBA.email,
      ADMIN_DE_PRUEBA.password,
    );
  });

  beforeEach(async () => {
    prueba.nuevaIp();
    await usuarios.delete({ id: Not(adminId) });
  });

  afterAll(() => prueba.cerrar());

  /** Crea un usuario directamente en la base y devuelve su id y su token. */
  const usuario = async (rol: Rol, email = `${rol}@prueba.local`) => {
    const { id } = await usuarios.save(
      usuarios.create({ email, passwordHash: hash, rol }),
    );
    return { id, token: await prueba.login(email, CLAVE) };
  };

  const como = (token: string) => {
    const http = prueba.http();
    const auth = <T extends { set(k: string, v: string): T }>(r: T) =>
      r.set('Authorization', `Bearer ${token}`);
    return {
      get: (url: string) => auth(http.get(url)),
      post: (url: string) => auth(http.post(url)),
      patch: (url: string) => auth(http.patch(url)),
      delete: (url: string) => auth(http.delete(url)),
    };
  };

  const mensaje = (body: unknown) => (body as { message: string }).message;

  describe('permisos', () => {
    it.each(['create', 'findAll', 'findOne', 'update', 'remove'])(
      '%s es solo para admin',
      (metodo) => {
        expect(rolesConAcceso(UsuariosController, metodo)).toEqual(['admin']);
        expect(esPublica(UsuariosController, metodo)).toBe(false);
      },
    );

    it('sin sesión responde 401', async () => {
      await prueba.http().get('/usuarios').expect(401);
    });

    it.each<Rol>(['staff', 'viewer'])(
      'un %s recibe 403 en todas las rutas',
      async (rol) => {
        const { id, token } = await usuario(rol);
        const api = como(token);

        await api.get('/usuarios').expect(403);
        await api.get(`/usuarios/${id}`).expect(403);
        await api
          .post('/usuarios')
          .send({ email: 'nuevo@prueba.local', password: CLAVE, rol: 'admin' })
          .expect(403);
        // Ni siquiera puede ascenderse a sí mismo.
        await api.patch(`/usuarios/${id}`).send({ rol: 'admin' }).expect(403);
        await api.delete(`/usuarios/${adminId}`).expect(403);

        await expect(usuarios.findOneByOrFail({ id })).resolves.toMatchObject({
          rol,
        });
        await expect(usuarios.count()).resolves.toBe(2);
      },
    );
  });

  describe('gestión de usuarios (admin)', () => {
    it('lista los usuarios sin exponer las contraseñas', async () => {
      await usuario('staff');

      const respuesta = await como(tokenAdmin).get('/usuarios').expect(200);

      const lista = respuesta.body as Array<Record<string, unknown>>;
      expect(lista.map((u) => u.email)).toEqual([
        ADMIN_DE_PRUEBA.email,
        'staff@prueba.local',
      ]);
      expect(JSON.stringify(lista)).not.toMatch(/passwordHash|\$2[aby]\$/);
    });

    it('crea un usuario que después puede iniciar sesión', async () => {
      const respuesta = await como(tokenAdmin)
        .post('/usuarios')
        .send({ email: 'Nuevo@Prueba.Local', password: CLAVE, rol: 'viewer' })
        .expect(201);

      expect(respuesta.body).toMatchObject({
        email: 'nuevo@prueba.local',
        rol: 'viewer',
      });
      expect(respuesta.body).not.toHaveProperty('passwordHash');
      await prueba.login('nuevo@prueba.local', CLAVE);
    });

    it('rechaza un rol desconocido o un email repetido', async () => {
      await como(tokenAdmin)
        .post('/usuarios')
        .send({ email: 'x@prueba.local', password: CLAVE, rol: 'root' })
        .expect(400);
      await como(tokenAdmin)
        .post('/usuarios')
        .send({ email: ADMIN_DE_PRUEBA.email, password: CLAVE, rol: 'staff' })
        .expect(409);
    });

    it('responde 404 con un id inexistente y 400 con uno no numérico', async () => {
      await como(tokenAdmin).get('/usuarios/9999').expect(404);
      await como(tokenAdmin).get('/usuarios/abc').expect(400);
    });

    it('al restablecer la contraseña la anterior deja de valer', async () => {
      const { id } = await usuario('staff');

      await como(tokenAdmin)
        .patch(`/usuarios/${id}`)
        .send({ password: 'Clave-restablecida-1' })
        .expect(200);

      await prueba
        .http()
        .post('/auth/login')
        .send({ email: 'staff@prueba.local', password: CLAVE })
        .expect(401);
      await prueba.login('staff@prueba.local', 'Clave-restablecida-1');
    });
  });

  describe('protecciones', () => {
    it('un admin no puede eliminarse a sí mismo', async () => {
      // Aunque haya otro admin, eliminarse a uno mismo no está permitido.
      await usuario('admin', 'otro-admin@prueba.local');

      const respuesta = await como(tokenAdmin)
        .delete(`/usuarios/${adminId}`)
        .expect(400);

      expect(mensaje(respuesta.body)).toBe(
        'No puedes eliminar tu propio usuario',
      );
      await expect(usuarios.findOneBy({ id: adminId })).resolves.not.toBeNull();
    });

    it('el último admin no puede quitarse el rol', async () => {
      const respuesta = await como(tokenAdmin)
        .patch(`/usuarios/${adminId}`)
        .send({ rol: 'staff' })
        .expect(400);

      expect(mensaje(respuesta.body)).toBe(
        'No se puede quitar el rol de admin al último administrador',
      );
      await expect(
        usuarios.findOneByOrFail({ id: adminId }),
      ).resolves.toMatchObject({ rol: 'admin' });
    });

    it('con dos admins se puede degradar a uno, pero no al que queda', async () => {
      const otro = await usuario('admin', 'otro-admin@prueba.local');

      await como(tokenAdmin)
        .patch(`/usuarios/${otro.id}`)
        .send({ rol: 'viewer' })
        .expect(200);
      // El token antiguo ya no da permisos de admin: el rol se lee de la base.
      await como(otro.token).get('/usuarios').expect(403);
      await como(tokenAdmin)
        .patch(`/usuarios/${adminId}`)
        .send({ rol: 'staff' })
        .expect(400);

      await expect(usuarios.count({ where: { rol: 'admin' } })).resolves.toBe(
        1,
      );
    });

    it('con dos admins uno puede eliminar al otro y siempre queda uno', async () => {
      const otro = await usuario('admin', 'otro-admin@prueba.local');

      await como(tokenAdmin)
        .delete(`/usuarios/${otro.id}`)
        .expect(200, { deleted: true });

      await expect(usuarios.count({ where: { rol: 'admin' } })).resolves.toBe(
        1,
      );
      // El usuario eliminado ya no puede usar su token.
      await como(otro.token).get('/usuarios').expect(401);
    });

    it('un usuario eliminado se conserva y su email no se puede reutilizar', async () => {
      const { id } = await usuario('staff');

      await como(tokenAdmin).delete(`/usuarios/${id}`).expect(200);

      await como(tokenAdmin).get(`/usuarios/${id}`).expect(404);
      await expect(
        usuarios.findOne({ where: { id }, withDeleted: true }),
      ).resolves.toMatchObject({ email: 'staff@prueba.local' });
      await como(tokenAdmin)
        .post('/usuarios')
        .send({ email: 'staff@prueba.local', password: CLAVE, rol: 'staff' })
        .expect(409);
    });
  });
});
