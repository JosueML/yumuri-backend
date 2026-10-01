import { ApiProperty } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  IsBoolean,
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
  @IsNumber({ allowNaN: false, allowInfinity: false })
  @Min(1)
  capacidadMax: number;

  @ApiProperty({ example: 'Vista al lago', required: false })
  @IsOptional()
  @IsString()
  descripcion?: string;

  @ApiProperty({ example: 50, description: 'Precio por noche en USD' })
  @Type(() => Number)
  @IsNumber({ allowNaN: false, allowInfinity: false })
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
