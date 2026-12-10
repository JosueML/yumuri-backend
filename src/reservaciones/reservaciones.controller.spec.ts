import { Test } from '@nestjs/testing';
import { ReservacionesController } from './reservaciones.controller';
import { ReservacionesService } from './reservaciones.service';

describe('ReservacionesController', () => {
  let controller: ReservacionesController;
  const service = {
    create: jest.fn(),
    findAll: jest.fn(),
    findOne: jest.fn(),
    update: jest.fn(),
    remove: jest.fn(),
    conflictos: jest.fn(),
    historial: jest.fn(),
    aprobar: jest.fn(),
    rechazar: jest.fn(),
    cancelar: jest.fn(),
    finalizar: jest.fn(),
  };

  beforeEach(async () => {
    jest.clearAllMocks();
    const module = await Test.createTestingModule({
      controllers: [ReservacionesController],
      providers: [{ provide: ReservacionesService, useValue: service }],
    }).compile();
    controller = module.get(ReservacionesController);
  });

  it('delega la creación al servicio', async () => {
    const payload = {
      nombreIglesia: 'Iglesia de prueba',
      nombreContacto: 'Pastor Test',
      telefonoContacto: '55522222',
      fechaInicio: '2027-12-01',
      fechaFin: '2027-12-05',
      cantPersonas: 80,
    };
    await controller.create(payload);
    expect(service.create).toHaveBeenCalledWith(payload);
  });

  it('delega los cambios de estado con su motivo', async () => {
    await controller.aprobar(1, { rechazarIds: [2] });
    await controller.rechazar(3, { motivo: 'Sin cupo' });
    await controller.cancelar(4, { motivo: 'Canceló' });
    await controller.finalizar(5);

    expect(service.aprobar).toHaveBeenCalledWith(1, { rechazarIds: [2] });
    expect(service.rechazar).toHaveBeenCalledWith(3, 'Sin cupo');
    expect(service.cancelar).toHaveBeenCalledWith(4, 'Canceló');
    expect(service.finalizar).toHaveBeenCalledWith(5);
  });

  it('aprobar sin cuerpo no rechaza ninguna solicitud', async () => {
    await controller.aprobar(1, undefined as never);
    expect(service.aprobar).toHaveBeenCalledWith(1, {});
  });

  it('expone conflictos e historial', async () => {
    await controller.conflictos(7);
    await controller.historial(7);
    expect(service.conflictos).toHaveBeenCalledWith(7);
    expect(service.historial).toHaveBeenCalledWith(7);
  });
});
