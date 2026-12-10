import { ConfigService } from '@nestjs/config';
import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { Comida } from '../comidas/entities/comida.entity';
import { Habitacione } from '../habitaciones/entities/habitacione.entity';
import { ReservacionesController } from './reservaciones.controller';
import { ReservacionesService } from './reservaciones.service';
import { Reservacione } from './entities/reservacione.entity';

describe('ReservacionesController', () => {
  let controller: ReservacionesController;
  let service: ReservacionesService;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      controllers: [ReservacionesController],
      providers: [
        ReservacionesService,
        { provide: ConfigService, useValue: { get: jest.fn() } },
        {
          provide: getRepositoryToken(Reservacione),
          useValue: {
            find: jest.fn().mockResolvedValue([]),
            findOne: jest.fn().mockResolvedValue(null),
            create: jest.fn((payload: Partial<Reservacione>) => payload),
            save: jest.fn((payload: Partial<Reservacione>) =>
              Promise.resolve({ id: 1, ...payload }),
            ),
            delete: jest.fn(),
            merge: jest.fn(
              (actual: Reservacione, payload: Partial<Reservacione>) => ({
                ...actual,
                ...payload,
              }),
            ),
          },
        },
        {
          provide: getRepositoryToken(Comida),
          useValue: {
            findBy: jest.fn().mockResolvedValue([]),
            findOne: jest.fn().mockResolvedValue(null),
            find: jest.fn().mockResolvedValue([]),
          },
        },
        {
          provide: getRepositoryToken(Habitacione),
          useValue: {
            findBy: jest.fn().mockResolvedValue([]),
            findOne: jest.fn().mockResolvedValue(null),
            find: jest.fn().mockResolvedValue([]),
          },
        },
      ],
    }).compile();

    controller = module.get<ReservacionesController>(ReservacionesController);
    service = module.get<ReservacionesService>(ReservacionesService);
  });

  it('should be defined', () => {
    expect(controller).toBeDefined();
  });

  it('debe delegar la creación al servicio', async () => {
    const payload = {
      nombreIglesia: 'Iglesia de prueba',
      nombreContacto: 'Pastor Test',
      telefonoContacto: '55522222',
      fechaInicio: '2026-12-01',
      fechaFin: '2026-12-05',
      cantPersonas: 80,
      estado: 'P' as const,
    };

    const spy = jest.spyOn(service, 'create').mockResolvedValue({
      id: 1,
      ...payload,
    } as Reservacione);

    await controller.create(payload);

    expect(spy).toHaveBeenCalledWith(payload);
  });
});
