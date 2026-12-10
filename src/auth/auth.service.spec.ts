import { Test, TestingModule } from '@nestjs/testing';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { getRepositoryToken } from '@nestjs/typeorm';
import * as bcrypt from 'bcryptjs';
import { AuthService } from './auth.service';
import { User } from './entities/user.entity';

describe('AuthService', () => {
  let service: AuthService;
  let config: Record<string, string | undefined>;
  let userRepository: {
    findOne: jest.Mock;
    save: jest.Mock;
    create: jest.Mock;
    count: jest.Mock;
    update: jest.Mock;
  };

  const passwordHash = bcrypt.hashSync('password123', 4);
  const admin = {
    id: 1,
    email: 'admin@campamento.com',
    passwordHash,
    nombre: 'Admin',
    rol: 'admin',
  };

  beforeEach(async () => {
    config = {};
    userRepository = {
      findOne: jest.fn(),
      save: jest.fn((user: Partial<User>) => Promise.resolve(user)),
      create: jest.fn((user: Partial<User>) => user),
      count: jest.fn(),
      update: jest.fn(),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        AuthService,
        {
          provide: JwtService,
          useValue: {
            signAsync: jest.fn(() => Promise.resolve('signed-token')),
          },
        },
        {
          provide: ConfigService,
          useValue: { get: jest.fn((key: string) => config[key]) },
        },
        {
          provide: getRepositoryToken(User),
          useValue: userRepository,
        },
      ],
    }).compile();

    service = module.get<AuthService>(AuthService);
  });

  it('valida un usuario con credenciales correctas', async () => {
    userRepository.findOne.mockResolvedValue(admin);

    const result = await service.validateUser(
      'Admin@Campamento.com ',
      'password123',
    );

    const [[consulta]] = userRepository.findOne.mock.calls as [
      [{ where: unknown; select: Record<string, boolean> }],
    ];
    expect(consulta.where).toEqual({ email: 'admin@campamento.com' });
    expect(consulta.select.passwordHash).toBe(true);
    expect(result).toMatchObject({ email: admin.email, rol: 'admin' });
    expect(result).not.toHaveProperty('passwordHash');
  });

  it('rechaza una contraseña incorrecta', async () => {
    userRepository.findOne.mockResolvedValue(admin);

    await expect(
      service.login({ email: admin.email, password: 'otra-clave' }),
    ).rejects.toThrow('Credenciales inválidas');
  });

  it('devuelve un access token en login', async () => {
    userRepository.findOne.mockResolvedValue(admin);

    const result = await service.login({
      email: admin.email,
      password: 'password123',
    });

    expect(result.access_token).toBe('signed-token');
    expect(result.user).toMatchObject({ email: admin.email });
  });

  it('migra un hash SHA-256 antiguo a bcrypt al iniciar sesión', async () => {
    userRepository.findOne.mockResolvedValue({
      ...admin,
      // sha256('password123')
      passwordHash:
        'SHA-256:ef92b778bafe771e89245b89ecbc08a44a4e166c06659911881f383d4473e94f',
    });

    await expect(
      service.validateUser(admin.email, 'password123'),
    ).resolves.toMatchObject({ email: admin.email });

    const [[cambios]] = userRepository.save.mock.calls as [
      [{ id: number; passwordHash: string }],
    ];
    expect(cambios.id).toBe(1);
    expect(cambios.passwordHash.startsWith('$2')).toBe(true);
  });

  describe('changePassword', () => {
    it('cambia la contraseña si la actual es correcta', async () => {
      userRepository.findOne.mockResolvedValue(admin);

      await service.changePassword(1, {
        passwordActual: 'password123',
        passwordNueva: 'nueva-clave-1',
      });

      const [[cambios]] = userRepository.save.mock.calls as [
        [{ id: number; passwordHash: string }],
      ];
      expect(await bcrypt.compare('nueva-clave-1', cambios.passwordHash)).toBe(
        true,
      );
    });

    it('rechaza si la contraseña actual es incorrecta', async () => {
      userRepository.findOne.mockResolvedValue(admin);

      await expect(
        service.changePassword(1, {
          passwordActual: 'equivocada',
          passwordNueva: 'nueva-clave-1',
        }),
      ).rejects.toThrow('La contraseña actual no es correcta');
      expect(userRepository.save).not.toHaveBeenCalled();
    });

    it('rechaza si la nueva es igual a la actual', async () => {
      userRepository.findOne.mockResolvedValue(admin);

      await expect(
        service.changePassword(1, {
          passwordActual: 'password123',
          passwordNueva: 'password123',
        }),
      ).rejects.toThrow('distinta');
    });
  });

  describe('seedAdmin', () => {
    it('crea el admin con contraseña bcrypt si no hay usuarios', async () => {
      userRepository.count.mockResolvedValue(0);
      config.ADMIN_EMAIL = 'Jefe@Campamento.com';
      config.ADMIN_PASSWORD = 'clave-segura-1';

      await service.seedAdmin();

      const [[guardado]] = userRepository.save.mock.calls as [[User]];
      expect(guardado).toMatchObject({
        email: 'jefe@campamento.com',
        rol: 'admin',
      });
      expect(
        await bcrypt.compare('clave-segura-1', guardado.passwordHash),
      ).toBe(true);
    });

    it('no hace nada si ya existen usuarios', async () => {
      userRepository.count.mockResolvedValue(1);
      config.ADMIN_EMAIL = 'jefe@campamento.com';
      config.ADMIN_PASSWORD = 'clave-segura-1';

      await service.seedAdmin();

      expect(userRepository.save).not.toHaveBeenCalled();
    });

    it('no crea nada si faltan las variables', async () => {
      userRepository.count.mockResolvedValue(0);

      await service.seedAdmin();

      expect(userRepository.save).not.toHaveBeenCalled();
    });

    it('rechaza una ADMIN_PASSWORD demasiado corta', async () => {
      userRepository.count.mockResolvedValue(0);
      config.ADMIN_EMAIL = 'jefe@campamento.com';
      config.ADMIN_PASSWORD = 'corta';

      await expect(service.seedAdmin()).rejects.toThrow('al menos 8');
    });
  });
});
