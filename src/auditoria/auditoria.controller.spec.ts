import { Test } from '@nestjs/testing';
import { esPublica, rolesConAcceso } from '../testing/permisos';
import { AuditoriaController } from './auditoria.controller';
import { AuditoriaService } from './auditoria.service';

describe('AuditoriaController', () => {
  let controller: AuditoriaController;
  const service = { findAll: jest.fn() };

  beforeEach(async () => {
    jest.clearAllMocks();
    const module = await Test.createTestingModule({
      controllers: [AuditoriaController],
      providers: [{ provide: AuditoriaService, useValue: service }],
    }).compile();
    controller = module.get(AuditoriaController);
  });

  it('solo un admin puede consultar la auditoría', () => {
    expect(rolesConAcceso(AuditoriaController, 'findAll')).toEqual(['admin']);
    expect(esPublica(AuditoriaController, 'findAll')).toBe(false);
  });

  it('devuelve lo que entrega el servicio', async () => {
    const registros = [{ id: 2, accion: 'DELETE' }];
    service.findAll.mockResolvedValue(registros);

    await expect(controller.findAll()).resolves.toBe(registros);
    expect(service.findAll).toHaveBeenCalledWith();
  });
});
