import { ApiProperty } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayUnique,
  IsArray,
  IsIn,
  IsInt,
  IsOptional,
  Min,
  ValidateNested,
} from 'class-validator';

export const OPCIONES_PRECIO = ['nuevo', 'anterior'] as const;
export type OpcionPrecio = (typeof OPCIONES_PRECIO)[number];

export class DecisionPrecioDto {
  @ApiProperty({ example: 12 })
  @Type(() => Number)
  @IsInt()
  @Min(1)
  reservacionId: number;

  @ApiProperty({
    enum: OPCIONES_PRECIO,
    description:
      'nuevo: aplica el precio nuevo; anterior: mantiene el que tenía',
  })
  @IsIn(OPCIONES_PRECIO)
  precio: OpcionPrecio;
}

/**
 * Campos que acompañan a un cambio de `precioActual` de una comida o
 * habitación: para cada reserva actual o futura que la usa hay que decidir si
 * toma el precio nuevo o mantiene el anterior.
 */
export class DecisionesPrecioDto {
  @ApiProperty({
    type: [DecisionPrecioDto],
    required: false,
    description:
      'Decisión para cada reserva afectada (ver GET .../reservas-afectadas?precio=...).',
  })
  @IsOptional()
  @IsArray()
  @ArrayUnique((decision: DecisionPrecioDto) => decision.reservacionId)
  @ValidateNested({ each: true })
  @Type(() => DecisionPrecioDto)
  decisionesPrecio?: DecisionPrecioDto[];

  @ApiProperty({
    enum: OPCIONES_PRECIO,
    required: false,
    description:
      'Decisión para todas las reservas afectadas que no aparezcan en decisionesPrecio.',
  })
  @IsOptional()
  @IsIn(OPCIONES_PRECIO)
  aplicarPrecioATodas?: OpcionPrecio;
}
