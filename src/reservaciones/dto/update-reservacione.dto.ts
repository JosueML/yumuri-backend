import { ApiHideProperty, PartialType } from '@nestjs/swagger';
import { IsOptional } from 'class-validator';
import { CreateReservacioneDto } from './create-reservacione.dto';

/**
 * Campos opcionales. Enviar `habitacionesIds` o `comidasAsignadas` reemplaza
 * la lista completa: lo que ya estaba conserva su precio, lo nuevo toma el
 * precio vigente y lo que falta se quita. `null` borra email y observaciones.
 */
export class UpdateReservacioneDto extends PartialType(CreateReservacioneDto) {
  /** Solo para dar un error claro: el estado cambia con los endpoints de estado. */
  @ApiHideProperty()
  @IsOptional()
  estado?: unknown;
}
