import {
  BadRequestException,
  ConflictException,
  NotFoundException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { FindOperator } from 'typeorm';
import { Comida } from '../comidas/entities/comida.entity';
import { Habitacione } from '../habitaciones/entities/habitacione.entity';
import { CreateReservacioneDto } from './dto/create-reservacione.dto';
import { Reservacione } from './entities/reservacione.entity';
import { ReservacionesService } from './reservaciones.service';

/** Evalúa un `where` simple de TypeORM sobre objetos en memoria. */
function cumpleWhere(
  item: Reservacione,
  where: Record<string, unknown> = {},
): boolean {
  return Object.entries(where).every(([campo, condicion]) => {
    const valor = item[campo as keyof Reservacione] as string | number;
    if (condicion instanceof FindOperator) {
      const esperado: unknown = condicion.value;
      switch (condicion.type) {
        case 'in':
          return (esperado as unknown[]).includes(valor);
        case 'not':
          return valor !== esperado;
        case 'lessThan':
          return valor < (esperado as string | number);
        case 'moreThan':
          return valor > (esperado as string | number);
        default:
          throw new Error(
            `Operador no soportado en el test: ${condicion.type}`,
          );
      }
    }
    return valor === condicion;
  });
}

const habitacion = (
  id: number,
  extra: Partial<Habitacione> = {},
): Habitacione =>
  ({ id, nombre: `Cabaña ${id}`, activo: true, ...extra }) as Habitacione;

const comida = (
  id: number,
  tipoMenu: 'D' | 'M' | 'C' = 'D',
  extra: Partial<Comida> = {},
): Comida =>
  ({ id, tipoMenu, nombre: `Comida ${id}`, activo: true, ...extra }) as Comida;

const reserva = (id: number, extra: Partial<Reservacione> = {}): Reservacione =>
  ({
    id,
    nombreIglesia: `Iglesia ${id}`,
    nombreContacto: 'Contacto',
    telefonoContacto: '555',
    fechaInicio: '2026-10-10',
    fechaFin: '2026-10-12',
    cantPersonas: 80,
    estado: 'P',
    comidas: [],
    habitaciones: [],
    comidasAsignadas: [],
    ...extra,
  }) as Reservacione;

const dtoBase = (
  extra: Partial<CreateReservacioneDto> = {},
): CreateReservacioneDto => ({
  nombreIglesia: 'Iglesia Nueva',
  nombreContacto: 'Pastor',
  telefonoContacto: '55500000',
  fechaInicio: '2026-10-10',
  fechaFin: '2026-10-12',
  cantPersonas: 80,
  ...extra,
});

describe('ReservacionesService', () => {
  let service: ReservacionesService;
  let reservas: Reservacione[];
  let habitaciones: Habitacione[];
  let comidas: Comida[];
  let capacidad: number | undefined;
  let reservacionRepository: {
    create: jest.Mock;
    save: jest.Mock;
    find: jest.Mock;
    findOne: jest.Mock;
    delete: jest.Mock;
    merge: jest.Mock;
  };
  let comidaRepository: { findBy: jest.Mock };
  let habitacionRepository: { findBy: jest.Mock };

  beforeEach(async () => {
    reservas = [];
    habitaciones = [habitacion(1), habitacion(2), habitacion(3)];
    comidas = [comida(1, 'D'), comida(2, 'M'), comida(3, 'C')];
    capacidad = 200;

    reservacionRepository = {
      create: jest.fn((payload: Partial<Reservacione>) => payload),
      save: jest.fn((payload: Partial<Reservacione>) =>
        Promise.resolve({ id: 99, ...payload }),
      ),
      find: jest.fn((opciones?: { where?: Record<string, unknown> }) =>
        Promise.resolve(
          reservas.filter((r) => cumpleWhere(r, opciones?.where)),
        ),
      ),
      findOne: jest.fn((opciones: { where: { id: number } }) =>
        Promise.resolve(
          reservas.find((r) => r.id === opciones.where.id) ?? null,
        ),
      ),
      delete: jest.fn(),
      merge: jest.fn(
        (actual: Reservacione, payload: Partial<Reservacione>) => ({
          ...actual,
          ...payload,
        }),
      ),
    };

    const porIds =
      <T extends { id: number }>(fuente: () => T[]) =>
      ({ id }: { id: FindOperator<number[]> }) =>
        Promise.resolve(fuente().filter((item) => id.value.includes(item.id)));

    comidaRepository = { findBy: jest.fn(porIds(() => comidas)) };
    habitacionRepository = { findBy: jest.fn(porIds(() => habitaciones)) };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        ReservacionesService,
        {
          provide: getRepositoryToken(Reservacione),
          useValue: reservacionRepository,
        },
        { provide: getRepositoryToken(Comida), useValue: comidaRepository },
        {
          provide: getRepositoryToken(Habitacione),
          useValue: habitacionRepository,
        },
        {
          provide: ConfigService,
          useValue: {
            get: jest.fn((clave: string) =>
              clave === 'campamento.capacidadMaximaTotal'
                ? capacidad
                : undefined,
            ),
          },
        },
      ],
    }).compile();

    service = module.get<ReservacionesService>(ReservacionesService);
  });

  describe('validaciones básicas', () => {
    it('acepta una reserva válida con comidas asignadas por día y orden', async () => {
      comidas = [
        comida(1, 'D'),
        comida(2, 'M'),
        comida(3, 'C'),
        comida(4, 'C'),
        comida(5, 'M'),
      ];

      const result = await service.create(
        dtoBase({
          emailContacto: 'juan@iglesia.com',
          observaciones: 'Grupo juvenil',
          estado: 'P',
          comidasAsignadas: [
            { fecha: '2026-10-10', tipoMenu: 'D', ordenDia: 1, comidaId: 1 },
            { fecha: '2026-10-10', tipoMenu: 'M', ordenDia: 2, comidaId: 2 },
            { fecha: '2026-10-10', tipoMenu: 'C', ordenDia: 3, comidaId: 3 },
            { fecha: '2026-10-10', tipoMenu: 'C', ordenDia: 4, comidaId: 4 },
            { fecha: '2026-10-10', tipoMenu: 'M', ordenDia: 5, comidaId: 5 },
          ],
        }),
      );

      expect(reservacionRepository.save).toHaveBeenCalled();
      expect(result).toMatchObject({ cantPersonas: 80, estado: 'P' });
      expect(result.comidasAsignadas).toHaveLength(5);
      // Las comidas asignadas se resuelven con una sola consulta (sin N+1).
      expect(comidaRepository.findBy).toHaveBeenCalledTimes(1);
    });

    it('rechaza una reserva con menos de 80 participantes', async () => {
      await expect(
        service.create(dtoBase({ cantPersonas: 79 })),
      ).rejects.toThrow(BadRequestException);
    });

    it('rechaza una comida asignada cuyo tipo no coincide', async () => {
      await expect(
        service.create(
          dtoBase({
            comidasAsignadas: [
              { fecha: '2026-10-10', tipoMenu: 'M', ordenDia: 1, comidaId: 1 },
            ],
          }),
        ),
      ).rejects.toThrow('La comida 1 no coincide con el tipo M');
    });

    it('rechaza una comida asignada inexistente', async () => {
      await expect(
        service.create(
          dtoBase({
            comidasAsignadas: [
              { fecha: '2026-10-10', tipoMenu: 'D', ordenDia: 1, comidaId: 42 },
            ],
          }),
        ),
      ).rejects.toThrow(NotFoundException);
    });
  });

  describe('habitaciones sin solapamiento', () => {
    it('rechaza una habitación ocupada en fechas que se cruzan (409)', async () => {
      reservas = [
        reserva(5, {
          fechaInicio: '2026-10-11',
          fechaFin: '2026-10-14',
          habitaciones: [habitacion(1)],
        }),
      ];

      const intento = service.create(dtoBase({ habitacionesIds: [1] }));
      await expect(intento).rejects.toThrow(ConflictException);
      await expect(intento).rejects.toThrow(/Cabaña 1.*id 1.*reserva 5/);
      expect(reservacionRepository.save).not.toHaveBeenCalled();
    });

    it('permite check-out y check-in el mismo día (fechaFin = fechaInicio)', async () => {
      reservas = [
        reserva(5, {
          fechaInicio: '2026-10-05',
          fechaFin: '2026-10-10',
          habitaciones: [habitacion(1)],
        }),
        reserva(6, {
          fechaInicio: '2026-10-12',
          fechaFin: '2026-10-15',
          habitaciones: [habitacion(1)],
        }),
      ];

      await expect(
        service.create(dtoBase({ habitacionesIds: [1] })),
      ).resolves.toBeDefined();
    });

    it('permite otra habitación libre en las mismas fechas', async () => {
      reservas = [reserva(5, { habitaciones: [habitacion(1)] })];

      await expect(
        service.create(dtoBase({ habitacionesIds: [2] })),
      ).resolves.toBeDefined();
    });

    it.each(['R', 'C'] as const)(
      'no cuenta reservas en estado %s',
      async (estado) => {
        reservas = [reserva(5, { estado, habitaciones: [habitacion(1)] })];

        await expect(
          service.create(dtoBase({ habitacionesIds: [1] })),
        ).resolves.toBeDefined();
      },
    );

    it.each(['P', 'A', 'F'] as const)(
      'sí cuenta reservas en estado %s',
      async (estado) => {
        reservas = [reserva(5, { estado, habitaciones: [habitacion(1)] })];

        await expect(
          service.create(dtoBase({ habitacionesIds: [1] })),
        ).rejects.toThrow(ConflictException);
      },
    );

    it('normaliza fechas con hora al comparar el borde', async () => {
      reservas = [
        reserva(5, {
          fechaInicio: '2026-10-05',
          fechaFin: '2026-10-10T00:00:00.000Z',
          habitaciones: [habitacion(1)],
        }),
      ];

      await expect(
        service.create(dtoBase({ habitacionesIds: [1] })),
      ).resolves.toBeDefined();
    });

    it('al actualizar excluye la propia reserva', async () => {
      reservas = [
        reserva(5, {
          fechaInicio: '2026-10-10',
          fechaFin: '2026-10-12',
          habitaciones: [habitacion(1)],
        }),
      ];

      await expect(
        service.update(5, { fechaFin: '2026-10-13', habitacionesIds: [1] }),
      ).resolves.toMatchObject({ fechaFin: '2026-10-13' });
    });

    it('al actualizar rechaza mover fechas sobre otra reserva con la misma habitación', async () => {
      reservas = [
        reserva(5, {
          fechaInicio: '2026-10-10',
          fechaFin: '2026-10-12',
          habitaciones: [habitacion(1)],
        }),
        reserva(6, {
          fechaInicio: '2026-10-12',
          fechaFin: '2026-10-15',
          habitaciones: [habitacion(1)],
        }),
      ];

      await expect(
        service.update(5, { fechaFin: '2026-10-13' }),
      ).rejects.toThrow(/reserva 6/);
    });

    it('al actualizar rechaza añadir una habitación ocupada', async () => {
      reservas = [
        reserva(5, { habitaciones: [habitacion(1)] }),
        reserva(6, { habitaciones: [habitacion(2)] }),
      ];

      await expect(
        service.update(5, { habitacionesIds: [1, 2] }),
      ).rejects.toThrow(ConflictException);
    });

    it('al cancelar no revisa disponibilidad', async () => {
      reservas = [
        reserva(5, { habitaciones: [habitacion(1)] }),
        reserva(6, { habitaciones: [habitacion(1)] }),
      ];

      await expect(
        service.update(5, { estado: 'C', fechaFin: '2026-10-13' }),
      ).resolves.toMatchObject({ estado: 'C' });
    });
  });

  describe('capacidad total del campamento', () => {
    it('rechaza si la suma supera la capacidad algún día (409)', async () => {
      reservas = [
        reserva(5, {
          fechaInicio: '2026-10-11',
          fechaFin: '2026-10-13',
          cantPersonas: 150,
        }),
      ];

      await expect(
        service.create(dtoBase({ cantPersonas: 80 })),
      ).rejects.toThrow(
        /capacidad máxima del campamento \(200 personas\) el día 2026-10-11: ya hay 150/,
      );
    });

    it('permite llenar exactamente la capacidad', async () => {
      reservas = [reserva(5, { cantPersonas: 120 })];

      await expect(
        service.create(dtoBase({ cantPersonas: 80 })),
      ).resolves.toBeDefined();
    });

    it('suma solo reservas que coinciden el mismo día', async () => {
      // 10→11 y 11→12 no coinciden nunca entre sí (borde semiabierto).
      reservas = [
        reserva(5, {
          fechaInicio: '2026-10-10',
          fechaFin: '2026-10-11',
          cantPersonas: 120,
        }),
        reserva(6, {
          fechaInicio: '2026-10-11',
          fechaFin: '2026-10-12',
          cantPersonas: 120,
        }),
      ];

      await expect(
        service.create(dtoBase({ cantPersonas: 80 })),
      ).resolves.toBeDefined();
    });

    it('no cuenta reservas rechazadas o canceladas', async () => {
      reservas = [
        reserva(5, { estado: 'R', cantPersonas: 150 }),
        reserva(6, { estado: 'C', cantPersonas: 150 }),
      ];

      await expect(
        service.create(dtoBase({ cantPersonas: 150 })),
      ).resolves.toBeDefined();
    });

    it('no aplica límite si la capacidad no está configurada', async () => {
      capacidad = undefined;
      reservas = [reserva(5, { cantPersonas: 500 })];

      await expect(
        service.create(dtoBase({ cantPersonas: 500 })),
      ).resolves.toBeDefined();
    });

    it('al actualizar excluye la propia reserva del cómputo', async () => {
      reservas = [reserva(5, { cantPersonas: 150 })];

      await expect(
        service.update(5, { cantPersonas: 200 }),
      ).resolves.toMatchObject({ cantPersonas: 200 });
    });

    it('al actualizar rechaza aumentar personas por encima del máximo', async () => {
      reservas = [
        reserva(5, { cantPersonas: 100 }),
        reserva(6, { cantPersonas: 100 }),
      ];

      await expect(service.update(5, { cantPersonas: 101 })).rejects.toThrow(
        ConflictException,
      );
    });
  });

  describe('elementos inactivos', () => {
    it('rechaza una habitación inactiva al crear (400)', async () => {
      habitaciones = [habitacion(1, { activo: false })];

      await expect(
        service.create(dtoBase({ habitacionesIds: [1] })),
      ).rejects.toThrow(/habitación "Cabaña 1" \(id 1\) está inactiva/);
    });

    it('rechaza una comida inactiva al crear (400)', async () => {
      comidas = [comida(1, 'D', { activo: false })];

      await expect(
        service.create(dtoBase({ comidasIds: [1] })),
      ).rejects.toThrow(BadRequestException);
    });

    it('rechaza una comida inactiva usada en comidasAsignadas', async () => {
      comidas = [comida(1, 'D', { activo: false })];

      await expect(
        service.create(
          dtoBase({
            comidasAsignadas: [
              { fecha: '2026-10-10', tipoMenu: 'D', ordenDia: 1, comidaId: 1 },
            ],
          }),
        ),
      ).rejects.toThrow(/comida "Comida 1" \(id 1\) está inactiva/);
    });

    it('al actualizar permite conservar elementos que ya tenía aunque estén inactivos', async () => {
      const habInactiva = habitacion(1, { activo: false });
      const comInactiva = comida(1, 'D', { activo: false });
      habitaciones = [habInactiva, habitacion(2)];
      comidas = [comInactiva, comida(2, 'M')];
      reservas = [
        reserva(5, { habitaciones: [habInactiva], comidas: [comInactiva] }),
      ];

      await expect(
        service.update(5, { habitacionesIds: [1, 2], comidasIds: [1, 2] }),
      ).resolves.toBeDefined();
    });

    it('al actualizar rechaza añadir un elemento inactivo', async () => {
      habitaciones = [habitacion(1), habitacion(2, { activo: false })];
      reservas = [reserva(5, { habitaciones: [habitacion(1)] })];

      await expect(
        service.update(5, { habitacionesIds: [1, 2] }),
      ).rejects.toThrow(/id 2\) está inactiva/);
    });
  });

  describe('transiciones de estado', () => {
    it('crea en P cuando no se indica estado', async () => {
      await expect(service.create(dtoBase())).resolves.toMatchObject({
        estado: 'P',
      });
    });

    it.each(['A', 'R', 'C', 'F'] as const)(
      'rechaza crear una reserva en estado %s',
      async (estado) => {
        await expect(service.create(dtoBase({ estado }))).rejects.toThrow(
          BadRequestException,
        );
      },
    );

    it.each([
      ['P', 'A'],
      ['P', 'R'],
      ['P', 'C'],
      ['A', 'C'],
      ['A', 'F'],
      ['P', 'P'],
      ['F', 'F'],
    ] as const)('permite %s → %s', async (origen, destino) => {
      reservas = [reserva(5, { estado: origen })];

      await expect(
        service.update(5, { estado: destino }),
      ).resolves.toMatchObject({ estado: destino });
    });

    it.each([
      ['P', 'F'],
      ['A', 'P'],
      ['A', 'R'],
      ['R', 'P'],
      ['R', 'A'],
      ['C', 'P'],
      ['C', 'A'],
      ['F', 'A'],
      ['F', 'C'],
    ] as const)('rechaza %s → %s', async (origen, destino) => {
      reservas = [reserva(5, { estado: origen })];

      await expect(service.update(5, { estado: destino })).rejects.toThrow(
        `No se puede cambiar el estado de la reserva de ${origen} a ${destino}`,
      );
    });
  });
});
