import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { CreateComidaDto } from './create-comida.dto';
import { UpdateComidaDto } from './update-comida.dto';

async function errores(clase: new () => object, payload: object) {
  const dto = plainToInstance(clase, payload);
  const resultado = await validate(dto);
  return { dto, propiedades: resultado.map((e) => e.property) };
}

const valido = { tipoMenu: 'D', nombre: 'Desayuno', precioActual: 5.5 };

describe('CreateComidaDto', () => {
  it('acepta un payload válido', async () => {
    expect((await errores(CreateComidaDto, valido)).propiedades).toEqual([]);
  });

  it('rechaza un tipo de menú inválido', async () => {
    const { propiedades } = await errores(CreateComidaDto, {
      ...valido,
      tipoMenu: 'X',
    });
    expect(propiedades).toEqual(['tipoMenu']);
  });

  it.each([5, 5.5, 5.25, 0])('acepta precio %p', async (precioActual) => {
    const { propiedades } = await errores(CreateComidaDto, {
      ...valido,
      precioActual,
    });
    expect(propiedades).toEqual([]);
  });

  it.each([5.123, -1])('rechaza precio %p', async (precioActual) => {
    const { propiedades } = await errores(CreateComidaDto, {
      ...valido,
      precioActual,
    });
    expect(propiedades).toEqual(['precioActual']);
  });

  it('recorta espacios y rechaza un nombre en blanco', async () => {
    const recortado = await errores(CreateComidaDto, {
      ...valido,
      nombre: '  Desayuno  ',
      descripcion: ' Con café ',
    });
    expect(recortado.propiedades).toEqual([]);
    expect(recortado.dto).toMatchObject({
      nombre: 'Desayuno',
      descripcion: 'Con café',
    });

    const blanco = await errores(CreateComidaDto, { ...valido, nombre: '   ' });
    expect(blanco.propiedades).toEqual(['nombre']);
  });
});

describe('UpdateComidaDto', () => {
  it('hereda las validaciones (máximo 2 decimales, recorte)', async () => {
    expect(
      (await errores(UpdateComidaDto, { precioActual: 1.999 })).propiedades,
    ).toEqual(['precioActual']);
    expect(
      (await errores(UpdateComidaDto, { nombre: ' ' })).propiedades,
    ).toEqual(['nombre']);
  });
});
