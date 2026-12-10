import { ConflictException, NotFoundException } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { Reservacione } from '../reservaciones/entities/reservacione.entity';
import { HabitacionesService } from './habitaciones.service';
import { Habitacione } from './entities/habitacione.entity';

const habitacion101 = {
  id: 1,
  nombre: 'Habitación 101',
  capacidadMax: 2,
  precioActual: 50,
  aireAcondicionado: true,
  activo: true,
};

describe('HabitacionesService', () => {
  let service: HabitacionesService;
  let repository: {
    find: jest.Mock;
    findOne: jest.Mock;
    create: jest.Mock;
    save: jest.Mock;
    delete: jest.Mock;
    merge: jest.Mock;
  };
  let reservaciones: { find: jest.Mock };

  beforeEach(async () => {
    repository = {
      find: jest.fn().mockResolvedValue([]),
      findOne: jest.fn().mockResolvedValue(null),
      create: jest.fn((payload: object) => payload),
      save: jest.fn((payload: object) =>
        Promise.resolve({ id: 1, ...payload }),
      ),
      delete: jest.fn().mockResolvedValue({ affected: 1 }),
      merge: jest.fn((actual: object, payload: object) => ({
        ...actual,
        ...payload,
      })),
    };
    reservaciones = { find: jest.fn().mockResolvedValue([]) };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        HabitacionesService,
        { provide: getRepositoryToken(Habitacione), useValue: repository },
        { provide: getRepositoryToken(Reservacione), useValue: reservaciones },
      ],
    }).compile();

    service = module.get<HabitacionesService>(HabitacionesService);
  });

  it('debe crear una habitación válida con valores por defecto', async () => {
    const result = await service.create({
      nombre: 'Habitación 101',
      capacidadMax: 2,
      precioActual: 50.75,
    });

    expect(result).toMatchObject({
      nombre: 'Habitación 101',
      capacidadMax: 2,
      precioActual: 50.75,
      aireAcondicionado: false,
      activo: true,
    });
  });

  it('debe actualizar solo los campos enviados', async () => {
    repository.findOne.mockResolvedValue({ ...habitacion101 });

    const result = await service.update(1, { precioActual: 55.5 });

    expect(result).toMatchObject({
      nombre: 'Habitación 101',
      capacidadMax: 2,
      precioActual: 55.5,
    });
  });

  describe('remove', () => {
    it('debe responder 404 si no existe', async () => {
      await expect(service.remove(99)).rejects.toThrow(NotFoundException);
      expect(repository.delete).not.toHaveBeenCalled();
    });

    it('debe eliminar una habitación sin reservas', async () => {
      repository.findOne.mockResolvedValue({ ...habitacion101 });

      await expect(service.remove(1)).resolves.toEqual({ deleted: true });
      expect(repository.delete).toHaveBeenCalledWith(1);
    });

    it('debe responder 409 si está en alguna reserva', async () => {
      repository.findOne.mockResolvedValue({ ...habitacion101 });
      reservaciones.find.mockResolvedValue([{ id: 3 }, { id: 5 }]);

      const promesa = service.remove(1);

      await expect(promesa).rejects.toThrow(ConflictException);
      await expect(promesa).rejects.toThrow(/reservas 3, 5\..*activo: false/);
      expect(reservaciones.find).toHaveBeenCalledWith(
        expect.objectContaining({ where: { habitaciones: { id: 1 } } }),
      );
      expect(repository.delete).not.toHaveBeenCalled();
    });
  });
});
