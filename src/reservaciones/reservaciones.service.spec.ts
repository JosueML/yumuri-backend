import { BadRequestException } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { Comida } from '../comidas/entities/comida.entity';
import { Habitacione } from '../habitaciones/entities/habitacione.entity';
import { Reservacione } from './entities/reservacione.entity';
import { ReservacionesService } from './reservaciones.service';

describe('ReservacionesService', () => {
  let service: ReservacionesService;
  let reservacionRepository: {
    create: jest.Mock;
    save: jest.Mock;
    find: jest.Mock;
    findOne: jest.Mock;
    delete: jest.Mock;
    merge: jest.Mock;
  };
  let comidaRepository: { findBy: jest.Mock; findOne: jest.Mock; find: jest.Mock };
  let habitacionRepository: { findBy: jest.Mock; findOne: jest.Mock; find: jest.Mock };

  beforeEach(async () => {
    reservacionRepository = {
      create: jest.fn((payload) => payload),
      save: jest.fn(async (payload) => ({ id: 1, ...payload })),
      find: jest.fn(),
      findOne: jest.fn(),
      delete: jest.fn(),
      merge: jest.fn((actual, payload) => ({ ...actual, ...payload })),
    };

    comidaRepository = {
      findBy: jest.fn(),
      findOne: jest.fn(),
      find: jest.fn(),
    };

    habitacionRepository = {
      findBy: jest.fn(),
      findOne: jest.fn(),
      find: jest.fn(),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        ReservacionesService,
        {
          provide: getRepositoryToken(Reservacione),
          useValue: reservacionRepository,
        },
        {
          provide: getRepositoryToken(Comida),
          useValue: comidaRepository,
        },
        {
          provide: getRepositoryToken(Habitacione),
          useValue: habitacionRepository,
        },
      ],
    }).compile();

    service = module.get<ReservacionesService>(ReservacionesService);
  });

  it('debe aceptar una reserva válida con comidas asignadas por día y orden del turno', async () => {
    comidaRepository.findBy.mockResolvedValue([
      { id: 1, tipoMenu: 'D' },
      { id: 2, tipoMenu: 'M' },
      { id: 3, tipoMenu: 'C' },
      { id: 4, tipoMenu: 'C' },
      { id: 5, tipoMenu: 'M' },
    ]);
    comidaRepository.findOne.mockImplementation(async ({ where }) => {
      const target = where.id;
      return {
        id: target,
        tipoMenu:
          target === 1 ? 'D' : target === 2 ? 'M' : target === 3 ? 'C' : target === 4 ? 'C' : 'M',
      };
    });

    const result = await service.create({
      nombreIglesia: 'Iglesia Vida Nueva',
      nombreContacto: 'Pastor Juan',
      telefonoContacto: '55512345',
      emailContacto: 'juan@iglesia.com',
      fechaInicio: '2026-10-10',
      fechaFin: '2026-10-12',
      cantPersonas: 80,
      observaciones: 'Grupo juvenil',
      estado: 'P',
      comidasAsignadas: [
        { fecha: '2026-10-10', tipoMenu: 'D', ordenDia: 1, comidaId: 1 },
        { fecha: '2026-10-10', tipoMenu: 'M', ordenDia: 2, comidaId: 2 },
        { fecha: '2026-10-10', tipoMenu: 'C', ordenDia: 3, comidaId: 3 },
        { fecha: '2026-10-10', tipoMenu: 'C', ordenDia: 4, comidaId: 4 },
        { fecha: '2026-10-10', tipoMenu: 'M', ordenDia: 5, comidaId: 5 },
      ],
    });

    expect(reservacionRepository.save).toHaveBeenCalled();
    expect(result).toMatchObject({
      nombreIglesia: 'Iglesia Vida Nueva',
      cantPersonas: 80,
      estado: 'P',
    });
    expect(result.comidasAsignadas).toHaveLength(5);
  });

  it('debe rechazar una reserva con menos de 80 participantes', async () => {
    await expect(
      service.create({
        nombreIglesia: 'Iglesia Pequeña',
        nombreContacto: 'Pastor Ana',
        telefonoContacto: '55555555',
        fechaInicio: '2026-11-10',
        fechaFin: '2026-11-12',
        cantPersonas: 79,
        estado: 'P',
      }),
    ).rejects.toThrow(BadRequestException);
  });
});
