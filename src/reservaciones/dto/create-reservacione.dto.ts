import { ApiProperty } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayUnique,
  IsArray,
  IsDateString,
  IsEmail,
  IsIn,
  IsInt,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  Min,
  ValidateNested,
} from 'class-validator';

export class ComidaAsignadaDto {
  @ApiProperty({ example: '2026-10-10', description: 'Fecha del turno' })
  @IsDateString()
  fecha: string;

  @ApiProperty({ example: 'D', description: 'Tipo de comida: D, M o C' })
  @IsString()
  @IsIn(['D', 'M', 'C'])
  tipoMenu: 'D' | 'M' | 'C';

  @ApiProperty({ example: 1, description: 'Orden de la comida dentro del día' })
  @Type(() => Number)
  @IsInt()
  @Min(1)
  ordenDia: number;

  @ApiProperty({ example: 3, description: 'ID de la comida asignada' })
  @Type(() => Number)
  @IsInt()
  @Min(1)
  comidaId: number;
}

export class CreateReservacioneDto {
  @ApiProperty({
    example: 'Iglesia Vida Nueva',
    description: 'Nombre de la iglesia solicitante',
  })
  @IsString()
  @IsNotEmpty()
  nombreIglesia: string;

  @ApiProperty({
    example: 'Pastor Juan',
    description: 'Nombre del líder o pastor responsable',
  })
  @IsString()
  @IsNotEmpty()
  nombreContacto: string;

  @ApiProperty({
    example: '+503 0000-0000',
    description: 'Teléfono de contacto del líder',
  })
  @IsString()
  @IsNotEmpty()
  telefonoContacto: string;

  @ApiProperty({
    example: 'juan@iglesia.org',
    required: false,
    description: 'Correo electrónico del líder',
  })
  @IsOptional()
  @IsEmail()
  emailContacto?: string;

  @ApiProperty({
    example: '2026-10-10',
    description: 'Fecha de inicio de la estancia',
  })
  @IsDateString()
  fechaInicio: string;

  @ApiProperty({
    example: '2026-10-15',
    description: 'Fecha de fin de la estancia',
  })
  @IsDateString()
  fechaFin: string;

  @ApiProperty({ example: 80, description: 'Cantidad total de participantes' })
  @Type(() => Number)
  @IsNumber({ allowNaN: false, allowInfinity: false })
  @Min(80)
  cantPersonas: number;

  @ApiProperty({
    example: [1, 2],
    required: false,
    description: 'IDs de comidas asociadas a la reserva',
  })
  @IsOptional()
  @IsArray()
  @ArrayUnique()
  @Type(() => Number)
  @IsInt({ each: true })
  @Min(1, { each: true })
  comidasIds?: number[];

  @ApiProperty({
    example: [
      {
        fecha: '2026-10-10',
        tipoMenu: 'D',
        ordenDia: 1,
        comidaId: 1,
      },
      {
        fecha: '2026-10-10',
        tipoMenu: 'M',
        ordenDia: 3,
        comidaId: 2,
      },
    ],
    required: false,
    description:
      'Asignación de comidas por día y orden dentro del día. Permite varios D/M/C por día y saltos.',
  })
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => ComidaAsignadaDto)
  comidasAsignadas?: ComidaAsignadaDto[];

  @ApiProperty({
    example: [1, 3],
    required: false,
    description: 'IDs de habitaciones asociadas a la reserva',
  })
  @IsOptional()
  @IsArray()
  @ArrayUnique()
  @Type(() => Number)
  @IsInt({ each: true })
  @Min(1, { each: true })
  habitacionesIds?: number[];

  @ApiProperty({
    example: 'Grupo juvenil',
    required: false,
    description: 'Observaciones generales',
  })
  @IsOptional()
  @IsString()
  observaciones?: string;

  @ApiProperty({
    example: 'P',
    required: false,
    description:
      'Estado de la reserva. Al crear solo se admite P (pendiente). Transiciones: P→A, P→R, P→C, A→C, A→F; R, C y F son finales.',
  })
  @IsOptional()
  @IsIn(['P', 'A', 'R', 'C', 'F'])
  estado?: 'P' | 'A' | 'R' | 'C' | 'F';
}
