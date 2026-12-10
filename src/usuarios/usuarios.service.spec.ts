import {
  BadRequestException,
  ConflictException,
  NotFoundException,
} from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import * as bcrypt from 'bcryptjs';
import { User } from '../auth/entities/user.entity';
import { UsuariosService } from './usuarios.service';

describe('UsuariosService', () => {
  let service: UsuariosService;
  let repo: {
    find: jest.Mock;
    findOne: jest.Mock;
    count: jest.Mock;
    create: jest.Mock;
    save: jest.Mock;
    softRemove: jest.Mock;
  };

  const staff = { id: 2, email: 'staff@test.local', rol: 'staff' } as User;
  const admin = { id: 1, email: 'admin@test.local', rol: 'admin' } as User;

  /** Usuario que devuelve la búsqueda por email (null = email libre). */
  let conEseEmail: Partial<User> | null;

  beforeEach(async () => {
    conEseEmail = null;
    const porId = jest.fn();
    repo = {
      find: jest.fn(),
      // La búsqueda por email (comprobar que esté libre) se responde aparte.
      findOne: jest.fn((opciones: { where: { email?: string } }) =>
        opciones.where.email !== undefined
          ? Promise.resolve(conEseEmail)
          : (porId(opciones) as Promise<User | null>),
      ),
      count: jest.fn(),
      create: jest.fn((u: Partial<User>) => u),
      save: jest.fn((u: Partial<User>) => Promise.resolve({ ...u, id: 3 })),
      softRemove: jest.fn(),
    };
    // Las pruebas configuran la búsqueda por id con repo.findOne.mockResolvedValue.
    repo.findOne.mockResolvedValue = (valor: unknown) =>
      porId.mockResolvedValue(valor);

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        UsuariosService,
        { provide: getRepositoryToken(User), useValue: repo },
      ],
    }).compile();

    service = module.get(UsuariosService);
  });

  describe('create', () => {
    it('normaliza el email y guarda la contraseña con bcrypt', async () => {
      repo.findOne.mockResolvedValue({ id: 3, email: 'nuevo@test.local' });

      await service.create({
        email: ' Nuevo@Test.local ',
        password: 'clave-segura-1',
        rol: 'viewer',
      });

      const [[guardado]] = repo.save.mock.calls as [[User]];
      expect(guardado.email).toBe('nuevo@test.local');
      expect(guardado.rol).toBe('viewer');
      expect(
        await bcrypt.compare('clave-segura-1', guardado.passwordHash),
      ).toBe(true);
    });

    it('rechaza un email ya registrado', async () => {
      conEseEmail = admin;

      await expect(
        service.create({
          email: 'staff@test.local',
          password: 'clave-segura-1',
          rol: 'staff',
        }),
      ).rejects.toThrow(ConflictException);
      expect(repo.save).not.toHaveBeenCalled();
    });
  });

  describe('update', () => {
    it('cambia el rol y restablece la contraseña', async () => {
      repo.findOne.mockResolvedValue(staff);

      await service.update(2, { rol: 'viewer', password: 'otra-clave-12' });

      const [[cambios]] = repo.save.mock.calls as [[Partial<User>]];
      expect(cambios.id).toBe(2);
      expect(cambios.rol).toBe('viewer');
      expect(await bcrypt.compare('otra-clave-12', cambios.passwordHash!)).toBe(
        true,
      );
    });

    it('no permite degradar al último admin', async () => {
      repo.findOne.mockResolvedValue(admin);
      repo.count.mockResolvedValue(1);

      await expect(service.update(1, { rol: 'staff' })).rejects.toThrow(
        'último administrador',
      );
      expect(repo.save).not.toHaveBeenCalled();
    });

    it('permite degradar a un admin si quedan otros', async () => {
      repo.findOne.mockResolvedValue(admin);
      repo.count.mockResolvedValue(2);

      await service.update(1, { rol: 'staff' });

      expect(repo.save).toHaveBeenCalledWith({ id: 1, rol: 'staff' });
    });

    it('rechaza cambiar a un email que ya usa otro usuario', async () => {
      repo.findOne.mockResolvedValue(staff);
      conEseEmail = admin;

      await expect(
        service.update(2, { email: 'admin@test.local' }),
      ).rejects.toThrow(ConflictException);
    });

    it('devuelve 404 si el usuario no existe', async () => {
      repo.findOne.mockResolvedValue(null);

      await expect(service.update(99, { nombre: 'x' })).rejects.toThrow(
        NotFoundException,
      );
    });
  });

  describe('remove', () => {
    it('no permite eliminarse a uno mismo', async () => {
      await expect(service.remove(1, 1)).rejects.toThrow(BadRequestException);
      expect(repo.softRemove).not.toHaveBeenCalled();
    });

    it('no permite eliminar al último admin', async () => {
      repo.findOne.mockResolvedValue(admin);
      repo.count.mockResolvedValue(1);

      await expect(service.remove(1, 5)).rejects.toThrow(
        'último administrador',
      );
    });

    it('rechaza el email de un usuario eliminado, que se conserva', async () => {
      conEseEmail = { ...staff, fechaEliminacion: new Date() };

      await expect(
        service.create({
          email: 'staff@test.local',
          password: 'clave-segura-1',
          rol: 'staff',
        }),
      ).rejects.toThrow('usuario eliminado');
    });

    it('elimina (borrado lógico) a otro usuario', async () => {
      repo.findOne.mockResolvedValue(staff);

      await expect(service.remove(2, 1)).resolves.toEqual({ deleted: true });
      expect(repo.softRemove).toHaveBeenCalledWith({ id: 2 });
    });
  });
});
