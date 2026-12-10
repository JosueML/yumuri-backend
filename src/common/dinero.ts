/**
 * Operaciones con importes de 2 decimales hechas en centavos enteros, para no
 * arrastrar errores de coma flotante (0.1 + 0.2).
 */
const aCentavos = (importe: number): number => Math.round(importe * 100);

export function multiplicar(precio: number, cantidad: number): number {
  return (aCentavos(precio) * cantidad) / 100;
}

export function sumar(importes: number[]): number {
  return (
    importes.reduce((total, importe) => total + aCentavos(importe), 0) / 100
  );
}
