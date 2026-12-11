import { conHoy, hoy, sumarDias } from './fechas';

describe('fechas', () => {
  it('sumarDias cruza meses y años', () => {
    expect(sumarDias('2026-12-30', 3)).toBe('2027-01-02');
    expect(sumarDias('2027-03-01', -1)).toBe('2027-02-28');
  });

  it('conHoy fija la fecha de hoy solo dentro de la función, también en código asíncrono', async () => {
    const real = hoy();
    const dentro = await conHoy('2020-05-04', async () => {
      await Promise.resolve();
      return hoy();
    });
    expect(dentro).toBe('2020-05-04');
    expect(hoy()).toBe(real);
  });
});
