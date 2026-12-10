import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { Reservacione } from '../reservaciones/entities/reservacione.entity';
import { HabitacionesController } from './habitaciones.controller';
import { HabitacionesService } from './habitaciones.service';
import { Habitacione } from './entities/habitacione.entity';

describe('HabitacionesController', () => {
  let controller: HabitacionesController;
  let service: HabitacionesService;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      controllers: [HabitacionesController],
      providers: [
        HabitacionesService,
        {
          provide: getRepositoryToken(Habitacione),
          useValue: {
            find: jest.fn().mockResolvedValue([]),
            findOne: jest.fn().mockResolvedValue(null),
            create: jest.fn((payload: object) => payload),
            save: jest.fn((payload: object) =>
              Promise.resolve({ id: 1, ...payload }),
            ),
            delete: jest.fn(),
            merge: jest.fn((actual: object, payload: object) => ({
              ...actual,
              ...payload,
            })),
          },
        },
        {
          provide: getRepositoryToken(Reservacione),
          useValue: { find: jest.fn().mockResolvedValue([]) },
        },
      ],
    }).compile();

    controller = module.get<HabitacionesController>(HabitacionesController);
    service = module.get<HabitacionesService>(HabitacionesService);
  });

  it('should be defined', () => {
    expect(controller).toBeDefined();
  });

  it('debe delegar la creación al servicio', async () => {
    const payload = {
      nombre: 'Habitación 102',
      capacidadMax: 3,
      aireAcondicionado: false,
      descripcion: 'Con baño privado',
      precioActual: 60,
      activo: true,
    };

    const spy = jest.spyOn(service, 'create').mockResolvedValue({
      id: 1,
      ...payload,
    } as unknown as Habitacione);

    await controller.create(payload);

    expect(spy).toHaveBeenCalledWith(payload);
  });
});
