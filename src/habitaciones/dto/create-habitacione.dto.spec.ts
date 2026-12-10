import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { CreateHabitacioneDto } from './create-habitacione.dto';
import { UpdateHabitacioneDto } from './update-habitacione.dto';

async function errores(clase: new () => object, payload: object) {
  const dto = plainToInstance(clase, payload);
  const resultado = await validate(dto);
  return { dto, propiedades: resultado.map((e) => e.property) };
}

const valido = { nombre: 'Habitación 101', capacidadMax: 2, precioActual: 50 };

describe('CreateHabitacioneDto', () => {
  it('acepta un payload válido', async () => {
    expect((await errores(CreateHabitacioneDto, valido)).propiedades).toEqual(
      [],
    );
  });

  it.each([0, 2.5])('rechaza capacidadMax %p', async (capacidadMax) => {
    const { propiedades } = await errores(CreateHabitacioneDto, {
      ...valido,
      capacidadMax,
    });
    expect(propiedades).toEqual(['capacidadMax']);
  });

  it.each([50.1, 50.25])('acepta precio %p', async (precioActual) => {
    const { propiedades } = await errores(CreateHabitacioneDto, {
      ...valido,
      precioActual,
    });
    expect(propiedades).toEqual([]);
  });

  it.each([50.255, -0.01])('rechaza precio %p', async (precioActual) => {
    const { propiedades } = await errores(CreateHabitacioneDto, {
      ...valido,
      precioActual,
    });
    expect(propiedades).toEqual(['precioActual']);
  });

  it('recorta espacios y rechaza un nombre en blanco', async () => {
    const recortado = await errores(CreateHabitacioneDto, {
      ...valido,
      nombre: ' Habitación 101 ',
    });
    expect(recortado.dto).toMatchObject({ nombre: 'Habitación 101' });

    const blanco = await errores(CreateHabitacioneDto, {
      ...valido,
      nombre: '  ',
    });
    expect(blanco.propiedades).toEqual(['nombre']);
  });
});

describe('UpdateHabitacioneDto', () => {
  it('hereda la validación de máximo 2 decimales', async () => {
    expect(
      (await errores(UpdateHabitacioneDto, { precioActual: 9.999 }))
        .propiedades,
    ).toEqual(['precioActual']);
  });
});
