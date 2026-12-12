import {
  Body,
  Controller,
  Get,
  HttpCode,
  Ip,
  Post,
  Query,
} from '@nestjs/common';
import {
  ApiConflictResponse,
  ApiForbiddenResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
  ApiTooManyRequestsResponse,
} from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { Public } from '../auth/decorators/public.decorator';
import { resolverLimitesPublicos } from '../config/configuracion-campamento';
import {
  CalendarioQueryDto,
  DisponibilidadQueryDto,
} from './dto/consultas-publicas.dto';
import { SolicitudPublicaDto } from './dto/solicitud-publica.dto';
import { PublicoService } from './publico.service';

// Los límites se leen en cada petición de las variables de entorno (ya
// validadas al arrancar por ConfiguracionCampamentoService).
const limites = () => resolverLimitesPublicos(process.env);
const LIMITE_CONSULTAS = {
  default: {
    limit: () => limites().consultas.limite,
    ttl: () => limites().consultas.ventanaMs,
  },
};
const LIMITE_SOLICITUDES = {
  default: {
    limit: () => limites().solicitudes.limite,
    ttl: () => limites().solicitudes.ventanaMs,
  },
};

/**
 * Endpoints sin sesión para el formulario público de reservas. Nunca exponen
 * nombres de iglesias, contactos ni ids de otras reservas.
 */
@ApiTags('publico')
@Public()
@ApiTooManyRequestsResponse({
  description: 'Demasiadas peticiones desde esta IP',
})
@Controller('publico')
export class PublicoController {
  constructor(private readonly publicoService: PublicoService) {}

  @Get('configuracion')
  @Throttle(LIMITE_CONSULTAS)
  @ApiOperation({
    summary: 'Datos del campamento y qué funciones públicas están habilitadas',
  })
  @ApiOkResponse({
    description:
      'Configuración pública. `captcha` indica si el formulario debe mostrar el widget del proveedor con `clavePublica` y enviar `captchaToken`; el secreto nunca se devuelve.',
    schema: {
      type: 'object',
      properties: {
        captcha: {
          type: 'object',
          properties: {
            activo: { type: 'boolean', example: true },
            proveedor: {
              type: 'string',
              enum: ['turnstile', 'recaptcha', 'hcaptcha'],
              nullable: true,
              example: 'turnstile',
            },
            clavePublica: {
              type: 'string',
              nullable: true,
              example: '0x4AAAAAAA-clave-publica-de-ejemplo',
            },
          },
        },
      },
    },
  })
  configuracion() {
    return this.publicoService.configuracionPublica();
  }

  @Get('disponibilidad')
  @Throttle(LIMITE_CONSULTAS)
  @ApiOperation({
    summary:
      'Si un rango de fechas está disponible y qué días están ocupados (máx. 366 días)',
  })
  @ApiForbiddenResponse({ description: 'DISPONIBILIDAD_PUBLICA=false' })
  disponibilidad(@Query() query: DisponibilidadQueryDto) {
    return this.publicoService.disponibilidad(
      query.fechaInicio,
      query.fechaFin,
    );
  }

  @Get('calendario')
  @Throttle(LIMITE_CONSULTAS)
  @ApiOperation({ summary: 'Días ocupados de un mes (YYYY-MM)' })
  @ApiForbiddenResponse({ description: 'DISPONIBILIDAD_PUBLICA=false' })
  calendario(@Query() query: CalendarioQueryDto) {
    return this.publicoService.calendario(query.mes);
  }

  @Get('catalogo')
  @Throttle(LIMITE_CONSULTAS)
  @ApiOperation({
    summary:
      'Habitaciones y comidas activas para elegir (precios si PRECIOS_PUBLICOS=true)',
  })
  catalogo() {
    return this.publicoService.catalogo();
  }

  @Post('solicitudes')
  @HttpCode(201)
  @Throttle(LIMITE_SOLICITUDES)
  @ApiOperation({
    summary: 'Enviar una solicitud de reserva (queda pendiente de aprobación)',
  })
  @ApiForbiddenResponse({ description: 'SOLICITUD_PUBLICA_HABILITADA=false' })
  @ApiConflictResponse({
    description:
      'Las fechas coinciden con otras reservas y RESERVAS_COINCIDENCIAS lo impide',
  })
  solicitar(@Body() dto: SolicitudPublicaDto, @Ip() ip: string) {
    return this.publicoService.solicitar(dto, ip);
  }
}
