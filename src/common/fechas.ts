/** Normaliza una fecha (string ISO o Date) a 'YYYY-MM-DD'. */
export function toDia(fecha: string | Date): string {
  return fecha instanceof Date
    ? fecha.toISOString().slice(0, 10)
    : String(fecha).slice(0, 10);
}

/** Fecha de hoy ('YYYY-MM-DD') en la zona horaria del servidor (variable TZ). */
export function hoy(): string {
  const ahora = new Date();
  const mes = String(ahora.getMonth() + 1).padStart(2, '0');
  const dia = String(ahora.getDate()).padStart(2, '0');
  return `${ahora.getFullYear()}-${mes}-${dia}`;
}

/**
 * Las estancias son intervalos semiabiertos [fechaInicio, fechaFin): el día de
 * salida no ocupa noche, así que una reserva que sale el día X y otra que
 * entra el día X no se solapan.
 */
export function seSolapan(
  inicioA: string,
  finA: string,
  inicioB: string,
  finB: string,
): boolean {
  return inicioA < finB && inicioB < finA;
}

/** Noches entre la entrada y la salida. */
export function noches(fechaInicio: string, fechaFin: string): number {
  const inicio = Date.parse(`${toDia(fechaInicio)}T00:00:00Z`);
  const fin = Date.parse(`${toDia(fechaFin)}T00:00:00Z`);
  return Math.max(0, Math.round((fin - inicio) / 86_400_000));
}
