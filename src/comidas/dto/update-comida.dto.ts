import { IntersectionType, PartialType } from '@nestjs/swagger';
import { DecisionesPrecioDto } from '../../reservaciones/dto/decision-precio.dto';
import { CreateComidaDto } from './create-comida.dto';

/**
 * Si cambia `precioActual` y hay reservas actuales o futuras que usan este
 * elemento, hay que indicar para cada una si toma el precio nuevo o mantiene
 * el anterior (`decisionesPrecio` y/o `aplicarPrecioATodas`).
 */
export class UpdateComidaDto extends IntersectionType(
  PartialType(CreateComidaDto),
  DecisionesPrecioDto,
) {}
