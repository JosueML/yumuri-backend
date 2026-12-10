import { Test } from '@nestjs/testing';
import { HabitacionesController } from './habitaciones.controller';
import { HabitacionesService } from './habitaciones.service';

describe('HabitacionesController', () => {
  let controller: HabitacionesController;
  const service = {
    create: jest.fn(),
    update: jest.fn(),
    reservasAfectadas: jest.fn(),
    historialPrecios: jest.fn(),
  };

  beforeEach(async () => {
    jest.clearAllMocks();
    const module = await Test.createTestingModule({
      controllers: [HabitacionesController],
      providers: [{ provide: HabitacionesService, useValue: service }],
    }).compile();
    controller = module.get(HabitacionesController);
  });

  it('delega la creación al servicio', async () => {
    const payload = { nombre: 'Cabaña', capacidadMax: 10, precioActual: 20 };
    await controller.create(payload);
    expect(service.create).toHaveBeenCalledWith(payload);
  });

  it('pasa las decisiones de precio junto con el cambio', async () => {
    const dto = {
      precioActual: 30,
      decisionesPrecio: [{ reservacionId: 4, precio: 'anterior' as const }],
      aplicarPrecioATodas: 'nuevo' as const,
    };
    await controller.update(1, dto);
    expect(service.update).toHaveBeenCalledWith(1, dto);
  });

  it('consulta reservas afectadas e historial de precios', async () => {
    await controller.reservasAfectadas(1, 30);
    await controller.historialPrecios(1);
    expect(service.reservasAfectadas).toHaveBeenCalledWith(1, 30);
    expect(service.historialPrecios).toHaveBeenCalledWith(1);
  });
});
