import {
  BadRequestException,
  ConflictException,
  NotFoundException,
} from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { QueryFailedError } from 'typeorm';
import { Reservacione } from '../reservaciones/entities/reservacione.entity';
import { Comida } from './entities/comida.entity';
import { ComidasService } from './comidas.service';

const comidaD1 = {
  id: 1,
  tipoMenu: 'D' as const,
  numeroItem: 1,
  nombre: 'Desayuno criollo',
  precioActual: 5,
  activo: true,
};

function errorUnicidad(driverError: Record<string, string>) {
  return new QueryFailedError(
    'INSERT INTO comida ...',
    [],
    Object.assign(new Error(String(driverError.message ?? '')), driverError),
  );
}

describe('ComidasService', () => {
  let service: ComidasService;
  let repository: {
    save: jest.Mock;
    findOne: jest.Mock;
    find: jest.Mock;
    delete: jest.Mock;
    create: jest.Mock;
    merge: jest.Mock;
  };
  let reservaciones: { find: jest.Mock };

  beforeEach(async () => {
    repository = {
      save: jest.fn((payload: object) =>
        Promise.resolve({ id: 3, ...payload }),
      ),
      findOne: jest.fn(),
      find: jest.fn().mockResolvedValue([]),
      delete: jest.fn().mockResolvedValue({ affected: 1 }),
      create: jest.fn((payload: object) => payload),
      merge: jest.fn((actual: object, payload: object) => ({
        ...actual,
        ...payload,
      })),
    };
    reservaciones = { find: jest.fn().mockResolvedValue([]) };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        ComidasService,
        { provide: getRepositoryToken(Comida), useValue: repository },
        { provide: getRepositoryToken(Reservacione), useValue: reservaciones },
      ],
    }).compile();

    service = module.get<ComidasService>(ComidasService);
  });

  describe('create', () => {
    it('debe asignar el numeroItem automaticamente por tipo', async () => {
      repository.find.mockResolvedValue([
        { id: 2, tipoMenu: 'D', numeroItem: 2 },
      ]);

      const result = await service.create({
        tipoMenu: 'D',
        nombre: 'Desayuno Americano',
        descripcion: 'Con café y fruta',
        precioActual: 5,
        activo: true,
      });

      expect(repository.create).toHaveBeenCalledWith(
        expect.objectContaining({ tipoMenu: 'D', numeroItem: 3 }),
      );
      expect(result).toMatchObject({
        tipoMenu: 'D',
        numeroItem: 3,
        nombre: 'Desayuno Americano',
        precioActual: 5,
      });
    });

    it.each([
      ['Postgres', { code: '23505', message: 'duplicate key value' }],
      [
        'sql.js',
        {
          message:
            'UNIQUE constraint failed: comida.tipoMenu, comida.numeroItem',
        },
      ],
      [
        'better-sqlite3',
        { code: 'SQLITE_CONSTRAINT_UNIQUE', message: 'UNIQUE constraint' },
      ],
    ])(
      'debe responder 409 si dos creaciones simultáneas chocan (%s)',
      async (_driver, driverError) => {
        repository.save.mockRejectedValue(errorUnicidad(driverError));

        const promesa = service.create({
          tipoMenu: 'D',
          nombre: 'Desayuno',
          precioActual: 5,
        });

        await expect(promesa).rejects.toThrow(ConflictException);
        await expect(promesa).rejects.toThrow(/D1/);
      },
    );

    it('no debe ocultar otros errores de base de datos', async () => {
      repository.save.mockRejectedValue(
        errorUnicidad({ code: '23502', message: 'not-null violation' }),
      );

      await expect(
        service.create({ tipoMenu: 'D', nombre: 'X', precioActual: 1 }),
      ).rejects.toThrow(QueryFailedError);
    });
  });

  describe('update', () => {
    it('debe rechazar que se envíe numeroItem', async () => {
      repository.findOne.mockResolvedValue({ ...comidaD1 });

      await expect(service.update(1, { numeroItem: 4 })).rejects.toThrow(
        BadRequestException,
      );
    });

    it('debe rechazar cambiar el tipo de menú si está en comidasAsignadas', async () => {
      repository.findOne.mockResolvedValue({ ...comidaD1 });
      reservaciones.find.mockResolvedValue([
        { id: 7, comidasAsignadas: [] },
        {
          id: 9,
          comidasAsignadas: [
            { fecha: '2026-12-20', tipoMenu: 'D', ordenDia: 1, comidaId: 1 },
          ],
        },
      ]);

      const promesa = service.update(1, { tipoMenu: 'M' });

      await expect(promesa).rejects.toThrow(BadRequestException);
      await expect(promesa).rejects.toThrow(/la reserva 9 como tipo D/);
      expect(repository.save).not.toHaveBeenCalled();
    });

    it('debe permitir cambiar el tipo si no está asignada y renumerar', async () => {
      repository.findOne.mockResolvedValue({ ...comidaD1 });
      repository.find.mockResolvedValue([{ tipoMenu: 'M', numeroItem: 4 }]);
      reservaciones.find.mockResolvedValue([
        {
          id: 9,
          comidasAsignadas: [
            { fecha: '2026-12-20', tipoMenu: 'D', ordenDia: 1, comidaId: 2 },
          ],
        },
      ]);

      const result = await service.update(1, { tipoMenu: 'M' });

      expect(result).toMatchObject({ tipoMenu: 'M', numeroItem: 5 });
    });

    it('no debe revisar reservas si el tipo no cambia', async () => {
      repository.findOne.mockResolvedValue({ ...comidaD1 });

      const result = await service.update(1, {
        tipoMenu: 'D',
        precioActual: 6.25,
      });

      expect(reservaciones.find).not.toHaveBeenCalled();
      expect(result).toMatchObject({ numeroItem: 1, precioActual: 6.25 });
    });

    it('debe responder 409 si el cambio de tipo choca por concurrencia', async () => {
      repository.findOne.mockResolvedValue({ ...comidaD1 });
      repository.save.mockRejectedValue(
        errorUnicidad({ code: '23505', message: 'duplicate key' }),
      );

      await expect(service.update(1, { tipoMenu: 'C' })).rejects.toThrow(
        ConflictException,
      );
    });
  });

  describe('remove', () => {
    it('debe responder 404 si no existe', async () => {
      repository.findOne.mockResolvedValue(null);

      await expect(service.remove(99)).rejects.toThrow(NotFoundException);
      expect(repository.delete).not.toHaveBeenCalled();
    });

    it('debe eliminar una comida que no está en ninguna reserva', async () => {
      repository.findOne.mockResolvedValue({ ...comidaD1 });

      await expect(service.remove(1)).resolves.toEqual({ deleted: true });
      expect(repository.delete).toHaveBeenCalledWith(1);
    });

    it('debe responder 409 si está en la relación reservacion_comida', async () => {
      repository.findOne.mockResolvedValue({ ...comidaD1 });
      reservaciones.find.mockImplementation((options: { where?: unknown }) =>
        Promise.resolve(options.where ? [{ id: 4 }] : []),
      );

      const promesa = service.remove(1);

      await expect(promesa).rejects.toThrow(ConflictException);
      await expect(promesa).rejects.toThrow(/activo: false/);
      expect(reservaciones.find).toHaveBeenCalledWith(
        expect.objectContaining({ where: { comidas: { id: 1 } } }),
      );
      expect(repository.delete).not.toHaveBeenCalled();
    });

    it('debe responder 409 si solo aparece en comidasAsignadas', async () => {
      repository.findOne.mockResolvedValue({ ...comidaD1 });
      reservaciones.find.mockImplementation((options: { where?: unknown }) =>
        Promise.resolve(
          options.where
            ? []
            : [
                {
                  id: 6,
                  comidasAsignadas: [
                    {
                      fecha: '2026-12-20',
                      tipoMenu: 'D',
                      ordenDia: 1,
                      comidaId: 1,
                    },
                  ],
                },
                { id: 8, comidasAsignadas: null },
              ],
        ),
      );

      await expect(service.remove(1)).rejects.toThrow(/la reserva 6\./);
      expect(repository.delete).not.toHaveBeenCalled();
    });
  });
});
