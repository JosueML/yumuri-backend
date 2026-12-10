import { ApiProperty } from '@nestjs/swagger';
import {
  IsEmail,
  IsIn,
  IsNotEmpty,
  IsOptional,
  IsString,
  MaxLength,
  MinLength,
} from 'class-validator';
import { PASSWORD_MAX, PASSWORD_MIN } from '../../auth/password';
import { ROLES } from '../../auth/roles';
import type { Rol } from '../../auth/roles';

export class CreateUsuarioDto {
  @ApiProperty({ example: 'recepcion@campamento.local' })
  @IsEmail()
  email: string;

  @ApiProperty({
    example: 'una-clave-segura',
    description: `Contraseña inicial (${PASSWORD_MIN}-${PASSWORD_MAX} caracteres)`,
  })
  @IsString()
  @MinLength(PASSWORD_MIN)
  @MaxLength(PASSWORD_MAX)
  password: string;

  @ApiProperty({ example: 'María Recepción', required: false })
  @IsOptional()
  @IsString()
  @IsNotEmpty()
  nombre?: string;

  @ApiProperty({ enum: ROLES, example: 'staff' })
  @IsIn(ROLES)
  rol: Rol;
}
