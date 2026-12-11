import { ApiProperty } from '@nestjs/swagger';
import { IsDateString, Matches } from 'class-validator';

const DIA = /^\d{4}-\d{2}-\d{2}$/;

export class DisponibilidadQueryDto {
  @ApiProperty({ example: '2027-03-10', description: 'Día de entrada' })
  @Matches(DIA, { message: 'fechaInicio debe tener el formato YYYY-MM-DD' })
  @IsDateString({}, { message: 'fechaInicio no es una fecha válida' })
  fechaInicio: string;

  @ApiProperty({
    example: '2027-03-13',
    description: 'Día de salida (no ocupa noche: intervalo [inicio, fin))',
  })
  @Matches(DIA, { message: 'fechaFin debe tener el formato YYYY-MM-DD' })
  @IsDateString({}, { message: 'fechaFin no es una fecha válida' })
  fechaFin: string;
}

export class CalendarioQueryDto {
  @ApiProperty({ example: '2027-03', description: 'Mes en formato YYYY-MM' })
  @Matches(/^\d{4}-(0[1-9]|1[0-2])$/, {
    message: 'mes debe tener el formato YYYY-MM (p. ej. 2027-03)',
  })
  mes: string;
}
