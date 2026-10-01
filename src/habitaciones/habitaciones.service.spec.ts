import { BadRequestException } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { HabitacionesService } from './habitaciones.service';
import { Habitacione } from './entities/habitacione.entity';

describe('HabitacionesService', () => {
  let service: HabitacionesService;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        HabitacionesService,
        {
          provide: getRepositoryToken(Habitacione),
          useValue: {
            find: jest.fn().mockResolvedValue([]),
            findOne: jest.fn().mockResolvedValue(null),
            create: jest.fn((payload) => payload),
            save: jest.fn(async (payload) => ({ id: 1, ...payload })),
            delete: jest.fn(),
            merge: jest.fn((actual, payload) => ({ ...actual, ...payload })),
          },
        },
      ],
    }).compile();

    service = module.get<HabitacionesService>(HabitacionesService);
  });

  it('debe crear una habitación válida', async () => {
    const result = await service.create({
      nombre: 'Habitación 101',
      capacidadMax: 2,
      precioActual: 50,
      aireAcondicionado: true,
      descripcion: 'Con vista al lago',
      activo: true,
    });

    expect(result).toMatchObject({
      nombre: 'Habitación 101',
      capacidadMax: 2,
      precioActual: 50,
    });
  });

  it('debe rechazar capacidad máxima inválida', async () => {
    await expect(
      service.create({
        nombre: 'Habitación inválida',
        capacidadMax: 0,
        precioActual: 0,
        aireAcondicionado: false,
        descripcion: 'No válida',
        activo: true,
      }),
    ).rejects.toThrow(BadRequestException);
  });
});
