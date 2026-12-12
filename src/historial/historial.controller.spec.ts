import { BadRequestException, INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { App } from 'supertest/types';
import { esPublica, rolesConAcceso } from '../testing/permisos';
import { HistorialController } from './historial.controller';
import { HistorialService } from './historial.service';

describe('HistorialController', () => {
  let app: INestApplication<App>;
  let controller: HistorialController;
  const service = {
    deEntidad: jest.fn().mockResolvedValue([]),
    recientes: jest.fn().mockResolvedValue([]),
  };

  beforeAll(async () => {
    const module = await Test.createTestingModule({
      controllers: [HistorialController],
      providers: [{ provide: HistorialService, useValue: service }],
    }).compile();
    app = module.createNestApplication();
    await app.init();
    controller = module.get(HistorialController);
  });

  afterAll(() => app.close());

  beforeEach(() => jest.clearAllMocks());

  describe('permisos', () => {
    it('solo un admin puede ver el historial', () => {
      expect(rolesConAcceso(HistorialController, 'find')).toEqual(['admin']);
      expect(esPublica(HistorialController, 'find')).toBe(false);
    });
  });

  describe('filtros', () => {
    it('sin filtros devuelve los cambios recientes de todo el sistema', async () => {
      await controller.find();
      expect(service.recientes).toHaveBeenCalledWith(undefined);
      expect(service.deEntidad).not.toHaveBeenCalled();
    });

    it('con solo la entidad devuelve los recientes de ese tipo', async () => {
      await controller.find('reservacion');
      expect(service.recientes).toHaveBeenCalledWith('reservacion');
    });

    it('con entidad y entidadId devuelve el historial de esa entidad', async () => {
      await controller.find('comida', 4);
      expect(service.deEntidad).toHaveBeenCalledWith('comida', 4);
      expect(service.recientes).not.toHaveBeenCalled();
    });

    it('rechaza entidades sin historial', () => {
      expect(() => controller.find('auditoria')).toThrow(BadRequestException);
      expect(() => controller.find('auditoria', 1)).toThrow(
        /Entidad desconocida/,
      );
      expect(service.recientes).not.toHaveBeenCalled();
      expect(service.deEntidad).not.toHaveBeenCalled();
    });

    it('exige la entidad cuando se indica entidadId', () => {
      expect(() => controller.find(undefined, 4)).toThrow(
        'Indica la entidad junto con entidadId',
      );
      expect(service.deEntidad).not.toHaveBeenCalled();
    });
  });

  describe('GET /historial', () => {
    it('convierte entidadId a número', async () => {
      await request(app.getHttpServer())
        .get('/historial?entidad=habitacion&entidadId=12')
        .expect(200);
      expect(service.deEntidad).toHaveBeenCalledWith('habitacion', 12);
    });

    it('responde 400 si entidadId no es un número', async () => {
      await request(app.getHttpServer())
        .get('/historial?entidad=habitacion&entidadId=abc')
        .expect(400);
      expect(service.deEntidad).not.toHaveBeenCalled();
    });

    it('responde 400 con una entidad desconocida', async () => {
      await request(app.getHttpServer())
        .get('/historial?entidad=usuarios')
        .expect(400);
    });

    it('sin parámetros devuelve los recientes', async () => {
      service.recientes.mockResolvedValueOnce([{ id: 1 }]);
      const respuesta = await request(app.getHttpServer())
        .get('/historial')
        .expect(200);
      expect(respuesta.body).toEqual([{ id: 1 }]);
    });
  });
});
