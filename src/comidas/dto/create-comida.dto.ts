import { ApiProperty } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  IsBoolean,
  IsIn,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  Min,
} from 'class-validator';

export class CreateComidaDto {
  @ApiProperty({ example: 'D', description: 'Tipo de menú: D, M o C' })
  @IsString()
  @IsIn(['D', 'M', 'C'])
  tipoMenu: 'D' | 'M' | 'C';

  @ApiProperty({
    example: 1,
    description: 'Número del ítem dentro del tipo. Se asigna automáticamente por el sistema.',
    required: false,
  })
  @IsOptional()
  @Type(() => Number)
  @IsNumber({ allowNaN: false, allowInfinity: false })
  @Min(1)
  numeroItem?: number;

  @ApiProperty({
    example: 'Desayuno Americano',
    description: 'Nombre del ítem',
  })
  @IsString()
  @IsNotEmpty()
  nombre: string;

  @ApiProperty({
    example: 'Desayuno con huevos y frutas',
    required: false,
  })
  @IsOptional()
  @IsString()
  descripcion?: string;

  @ApiProperty({ example: 5.5, description: 'Precio actual del ítem en USD' })
  @Type(() => Number)
  @IsNumber({ allowNaN: false, allowInfinity: false })
  @Min(0)
  precioActual: number;

  @ApiProperty({
    example: true,
    required: false,
    description: 'Si está activo para nuevas reservas',
  })
  @IsOptional()
  @IsBoolean()
  activo?: boolean;
}
