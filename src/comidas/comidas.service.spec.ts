import { BadRequestException } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { Comida } from './entities/comida.entity';
import { ComidasService } from './comidas.service';

describe('ComidasService', () => {
  let service: ComidasService;
  let repository: {
    save: jest.Mock;
    findOne: jest.Mock;
    find: jest.Mock;
    delete: jest.Mock;
    create: jest.Mock;
  };

  beforeEach(async () => {
    repository = {
      save: jest.fn(),
      findOne: jest.fn(),
      find: jest.fn(),
      delete: jest.fn(),
      create: jest.fn(),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        ComidasService,
        {
          provide: getRepositoryToken(Comida),
          useValue: repository,
        },
      ],
    }).compile();

    service = module.get<ComidasService>(ComidasService);
  });

  it('debe asignar el numeroItem automaticamente por tipo', async () => {
    repository.find.mockResolvedValue([
      {
        id: 2,
        tipoMenu: 'D',
        numeroItem: 2,
      },
    ]);
    repository.findOne.mockResolvedValue(null);
    repository.create.mockImplementation((payload) => payload);
    repository.save.mockImplementation(async (payload) => ({
      id: 3,
      ...payload,
    }));

    const result = await service.create({
      tipoMenu: 'D',
      nombre: 'Desayuno Americano',
      descripcion: 'Con café y fruta',
      precioActual: 5,
      activo: true,
    });

    expect(repository.create).toHaveBeenCalledWith(
      expect.objectContaining({
        tipoMenu: 'D',
        numeroItem: 3,
      }),
    );
    expect(result).toMatchObject({
      tipoMenu: 'D',
      numeroItem: 3,
      nombre: 'Desayuno Americano',
      precioActual: 5,
    });
  });

  it('debe rechazar un tipo de menú inválido', async () => {
    await expect(
      service.create({
        tipoMenu: 'X' as 'D',
        nombre: 'Comida inválida',
        descripcion: 'Sin tipo válido',
        precioActual: 7,
        activo: true,
      }),
    ).rejects.toThrow(BadRequestException);
  });
});
