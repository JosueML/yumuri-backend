import { ApiProperty } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayUnique,
  IsArray,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  Min,
} from 'class-validator';

export class AprobarReservaDto {
  @ApiProperty({
    example: [4, 7],
    required: false,
    description:
      'Solicitudes pendientes que se cruzan con esta y se rechazan al aprobarla. Las que no se indiquen quedan pendientes y bloqueadas (ver GET /reservaciones/:id/conflictos).',
  })
  @IsOptional()
  @IsArray()
  @ArrayUnique()
  @Type(() => Number)
  @IsInt({ each: true })
  @Min(1, { each: true })
  rechazarIds?: number[];

  @ApiProperty({
    example: 'Las fechas se asignaron a otra iglesia',
    required: false,
    description: 'Motivo que se guarda en las solicitudes rechazadas',
  })
  @IsOptional()
  @IsString()
  @IsNotEmpty()
  motivoRechazo?: string;
}

export class MotivoEstadoDto {
  @ApiProperty({ example: 'La iglesia canceló el retiro' })
  @IsString()
  @IsNotEmpty()
  motivo: string;
}
