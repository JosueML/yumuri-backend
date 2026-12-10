import { getMetadataArgsStorage } from 'typeorm';
import { Habitacione } from '../../habitaciones/entities/habitacione.entity';
import { Comida } from './comida.entity';
import { decimalTransformer } from './decimal.transformer';

describe('decimalTransformer', () => {
  it('convierte a number el string que devuelve Postgres', () => {
    expect(decimalTransformer.from('12.50')).toBe(12.5);
    expect(decimalTransformer.from(7)).toBe(7);
    expect(decimalTransformer.from(null)).toBeNull();
  });

  it('deja pasar el valor al escribir', () => {
    expect(decimalTransformer.to(3.25)).toBe(3.25);
  });
});

describe('metadatos de entidades', () => {
  const storage = getMetadataArgsStorage();

  it.each([Comida, Habitacione])(
    '%p.precioActual es decimal(10,2) con transformer',
    (entidad) => {
      const columna = storage.columns.find(
        (c) => c.target === entidad && c.propertyName === 'precioActual',
      );
      expect(columna?.options).toMatchObject({
        type: 'decimal',
        precision: 10,
        scale: 2,
        transformer: decimalTransformer,
      });
    },
  );

  it('Comida tiene restricción única (tipoMenu, numeroItem)', () => {
    const unica = storage.uniques.find((u) => u.target === Comida);
    expect(unica?.columns).toEqual(['tipoMenu', 'numeroItem']);
  });
});
