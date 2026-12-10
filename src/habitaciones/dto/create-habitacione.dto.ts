import { ApiProperty } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  IsBoolean,
  IsInt,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  Min,
} from 'class-validator';

export class CreateHabitacioneDto {
  @ApiProperty({
    example: 'Habitación 101',
    description: 'Nombre o número de la habitación',
  })
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() : value,
  )
  @IsString()
  @IsNotEmpty()
  nombre: string;

  @ApiProperty({
    example: true,
    required: false,
    description: 'Indica si tiene aire acondicionado',
  })
  @IsOptional()
  @IsBoolean()
  aireAcondicionado?: boolean;

  @ApiProperty({ example: 2, description: 'Máxima capacidad de personas' })
  @Type(() => Number)
  @IsInt()
  @Min(1)
  capacidadMax: number;

  @ApiProperty({ example: 'Vista al lago', required: false })
  @IsOptional()
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() : value,
  )
  @IsString()
  descripcion?: string;

  @ApiProperty({ example: 50, description: 'Precio por noche en USD' })
  @Type(() => Number)
  @IsNumber(
    { allowNaN: false, allowInfinity: false, maxDecimalPlaces: 2 },
    { message: 'precioActual debe ser un número con como máximo 2 decimales' },
  )
  @Min(0)
  precioActual: number;

  @ApiProperty({
    example: true,
    required: false,
    description: 'Disponibilidad para nuevas reservas',
  })
  @IsOptional()
  @IsBoolean()
  activo?: boolean;
}
