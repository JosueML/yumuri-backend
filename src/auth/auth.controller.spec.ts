import { Not, Repository } from 'typeorm';
import {
  ADMIN_DE_PRUEBA,
  AppDePrueba,
  crearAppDePrueba,
} from '../testing/app-de-prueba';
import { esPublica, rolesConAcceso } from '../testing/permisos';
import { AuthController } from './auth.controller';
import { User } from './entities/user.entity';
import { hashPassword } from './password';

const { email: ADMIN_EMAIL, password: ADMIN_PASSWORD } = ADMIN_DE_PRUEBA;
const STAFF_PASSWORD = 'Clave-staff-1234';

/**
 * AuthModule real (JWT, guards globales y límites de peticiones) sobre una
 * base SQLite en memoria. El admin inicial se crea al arrancar.
 */
describe('AuthController (HTTP, base de datos en memoria)', () => {
  let prueba: AppDePrueba;
  let usuarios: Repository<User>;
  let staffHash: string;

  beforeAll(async () => {
    staffHash = await hashPassword(STAFF_PASSWORD);
    prueba = await crearAppDePrueba();
    usuarios = prueba.dataSource.getRepository(User);
  });

  beforeEach(async () => {
    // Cada prueba con su IP, para que el límite de login no se arrastre.
    prueba.nuevaIp();
    // Solo queda el admin inicial.
    await usuarios.delete({ email: Not(ADMIN_EMAIL) });
  });

  afterAll(() => prueba.cerrar());

  const http = () => prueba.http();
  const login = (email: string, password: string) =>
    prueba.login(email, password);

  const crearStaff = () =>
    usuarios.save(
      usuarios.create({
        email: 'staff@auth.local',
        passwordHash: staffHash,
        nombre: 'Staff',
        rol: 'staff',
      }),
    );

  describe('permisos', () => {
    it('el login es público', () => {
      expect(esPublica(AuthController, 'login')).toBe(true);
    });

    it.each(['me', 'changePassword'])(
      '%s exige sesión y lo puede usar cualquier rol',
      (metodo) => {
        expect(esPublica(AuthController, metodo)).toBe(false);
        expect(rolesConAcceso(AuthController, metodo)).toEqual([
          'admin',
          'staff',
          'viewer',
        ]);
      },
    );
  });

  describe('POST /auth/login', () => {
    it('con credenciales correctas devuelve un token y el usuario sin contraseña', async () => {
      const respuesta = await http()
        .post('/auth/login')
        .send({ email: ADMIN_EMAIL, password: ADMIN_PASSWORD })
        .expect(200);

      const body = respuesta.body as {
        access_token: string;
        user: Record<string, unknown>;
      };
      expect(body.access_token).toEqual(expect.any(String));
      expect(body.user).toMatchObject({ email: ADMIN_EMAIL, rol: 'admin' });
      expect(body.user).not.toHaveProperty('passwordHash');
      expect(JSON.stringify(body)).not.toContain('$2');
    });

    it('ignora las mayúsculas del email', async () => {
      await http()
        .post('/auth/login')
        .send({ email: ADMIN_EMAIL.toUpperCase(), password: ADMIN_PASSWORD })
        .expect(200);
    });

    it('con una contraseña incorrecta responde 401 sin token', async () => {
      const respuesta = await http()
        .post('/auth/login')
        .send({ email: ADMIN_EMAIL, password: 'Clave-incorrecta' })
        .expect(401);
      expect(respuesta.body).toMatchObject({
        message: 'Credenciales inválidas',
      });
      expect(respuesta.body).not.toHaveProperty('access_token');
    });

    it('un email desconocido da el mismo error que una contraseña incorrecta', async () => {
      const respuesta = await http()
        .post('/auth/login')
        .send({ email: 'nadie@auth.local', password: ADMIN_PASSWORD })
        .expect(401);
      expect(respuesta.body).toMatchObject({
        message: 'Credenciales inválidas',
      });
    });

    it('un usuario eliminado ya no puede entrar', async () => {
      const staff = await crearStaff();
      await usuarios.softRemove(staff);

      await http()
        .post('/auth/login')
        .send({ email: 'staff@auth.local', password: STAFF_PASSWORD })
        .expect(401);
    });

    it('valida el cuerpo de la petición', async () => {
      await http()
        .post('/auth/login')
        .send({ email: 'no-es-email', password: ADMIN_PASSWORD })
        .expect(400);
      await http().post('/auth/login').send({ email: ADMIN_EMAIL }).expect(400);
    });

    it('limita a 5 intentos por minuto', async () => {
      for (let i = 0; i < 5; i++) {
        await http()
          .post('/auth/login')
          .send({ email: ADMIN_EMAIL, password: 'Clave-incorrecta' })
          .expect(401);
      }
      await http()
        .post('/auth/login')
        .send({ email: ADMIN_EMAIL, password: ADMIN_PASSWORD })
        .expect(429);
    });
  });

  describe('GET /auth/me', () => {
    it('devuelve el usuario del token', async () => {
      await crearStaff();
      const token = await login('staff@auth.local', STAFF_PASSWORD);

      const respuesta = await http()
        .get('/auth/me')
        .set('Authorization', `Bearer ${token}`)
        .expect(200);

      expect(respuesta.body).toMatchObject({
        email: 'staff@auth.local',
        rol: 'staff',
      });
      expect(respuesta.body).not.toHaveProperty('passwordHash');
    });

    it('sin token o con un token inválido responde 401', async () => {
      await http().get('/auth/me').expect(401);
      await http()
        .get('/auth/me')
        .set('Authorization', 'Bearer no-es-un-token')
        .expect(401);
    });

    it('el token de un usuario eliminado deja de servir', async () => {
      const staff = await crearStaff();
      const token = await login('staff@auth.local', STAFF_PASSWORD);
      await usuarios.softRemove(staff);

      await http()
        .get('/auth/me')
        .set('Authorization', `Bearer ${token}`)
        .expect(401);
    });
  });

  describe('PATCH /auth/me/password', () => {
    const NUEVA = 'Clave-nueva-5678';

    it('cambia la contraseña: la anterior deja de valer y la nueva funciona', async () => {
      await crearStaff();
      const token = await login('staff@auth.local', STAFF_PASSWORD);

      await http()
        .patch('/auth/me/password')
        .set('Authorization', `Bearer ${token}`)
        .send({ passwordActual: STAFF_PASSWORD, passwordNueva: NUEVA })
        .expect(204);

      await http()
        .post('/auth/login')
        .send({ email: 'staff@auth.local', password: STAFF_PASSWORD })
        .expect(401);
      await login('staff@auth.local', NUEVA);
    });

    it('solo cambia la contraseña del usuario del token', async () => {
      await crearStaff();
      const token = await login('staff@auth.local', STAFF_PASSWORD);

      await http()
        .patch('/auth/me/password')
        .set('Authorization', `Bearer ${token}`)
        .send({ passwordActual: STAFF_PASSWORD, passwordNueva: NUEVA })
        .expect(204);

      await login(ADMIN_EMAIL, ADMIN_PASSWORD);
    });

    it('rechaza una contraseña actual incorrecta', async () => {
      const token = await login(ADMIN_EMAIL, ADMIN_PASSWORD);

      const respuesta = await http()
        .patch('/auth/me/password')
        .set('Authorization', `Bearer ${token}`)
        .send({ passwordActual: 'Otra-clave-999', passwordNueva: NUEVA })
        .expect(400);
      expect(respuesta.body).toMatchObject({
        message: 'La contraseña actual no es correcta',
      });
      await login(ADMIN_EMAIL, ADMIN_PASSWORD);
    });

    it('rechaza que la nueva sea igual a la actual', async () => {
      const token = await login(ADMIN_EMAIL, ADMIN_PASSWORD);

      await http()
        .patch('/auth/me/password')
        .set('Authorization', `Bearer ${token}`)
        .send({ passwordActual: ADMIN_PASSWORD, passwordNueva: ADMIN_PASSWORD })
        .expect(400);
    });

    it('rechaza una contraseña nueva demasiado corta', async () => {
      const token = await login(ADMIN_EMAIL, ADMIN_PASSWORD);

      await http()
        .patch('/auth/me/password')
        .set('Authorization', `Bearer ${token}`)
        .send({ passwordActual: ADMIN_PASSWORD, passwordNueva: 'corta' })
        .expect(400);
    });

    it('exige sesión', async () => {
      await http()
        .patch('/auth/me/password')
        .send({ passwordActual: ADMIN_PASSWORD, passwordNueva: NUEVA })
        .expect(401);
    });
  });
});
