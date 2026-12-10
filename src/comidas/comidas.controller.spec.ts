import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { Reservacione } from '../reservaciones/entities/reservacione.entity';
import { ComidasController } from './comidas.controller';
import { ComidasService } from './comidas.service';
import { Comida } from './entities/comida.entity';

describe('ComidasController', () => {
  let controller: ComidasController;
  let service: ComidasService;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      controllers: [ComidasController],
      providers: [
        ComidasService,
        {
          provide: getRepositoryToken(Comida),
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
            findBy: jest.fn(),
          },
        },
        {
          provide: getRepositoryToken(Reservacione),
          useValue: { find: jest.fn().mockResolvedValue([]) },
        },
      ],
    }).compile();

    controller = module.get<ComidasController>(ComidasController);
    service = module.get<ComidasService>(ComidasService);
  });

  it('should be defined', () => {
    expect(controller).toBeDefined();
  });

  it('debe delegar la creación al servicio', async () => {
    const payload = {
      tipoMenu: 'D' as const,
      nombre: 'Desayuno Light',
      descripcion: 'Light',
      precioActual: 3.5,
      activo: true,
    };

    const spy = jest.spyOn(service, 'create').mockResolvedValue({
      id: 1,
      numeroItem: 1,
      ...payload,
    } as unknown as Comida);

    await controller.create(payload);

    expect(spy).toHaveBeenCalledWith(payload);
  });
});
