import { ApiProperty } from '@nestjs/swagger';
import { IsOptional, IsString, MaxLength } from 'class-validator';
import { CreateReservacioneDto } from '../../reservaciones/dto/create-reservacione.dto';

/**
 * Solicitud de reserva del público: los mismos datos y validaciones que la
 * creación interna, más el campo trampa y el token de CAPTCHA.
 */
export class SolicitudPublicaDto extends CreateReservacioneDto {
  @ApiProperty({
    required: false,
    description:
      'Campo trampa (honeypot): el formulario lo oculta y debe llegar vacío. Si llega relleno, la solicitud no se guarda.',
    example: '',
  })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  sitioWeb?: string;

  @ApiProperty({
    required: false,
    description:
      'Token del CAPTCHA. Solo es obligatorio si GET /publico/configuracion indica captcha.activo = true.',
  })
  @IsOptional()
  @IsString()
  @MaxLength(4096)
  captchaToken?: string;
}
