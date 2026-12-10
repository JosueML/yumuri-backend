import {
  BadRequestException,
  Controller,
  Get,
  ParseIntPipe,
  Query,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiOperation,
  ApiQuery,
  ApiTags,
} from '@nestjs/swagger';
import { Roles } from '../auth/decorators/roles.decorator';
import { SOLO_ADMIN } from '../auth/roles';
import { HistorialService } from './historial.service';
import { TABLAS_CON_HISTORIAL } from './historial.subscriber';

@ApiBearerAuth()
@ApiTags('historial')
@Roles(...SOLO_ADMIN)
@Controller('historial')
export class HistorialController {
  constructor(private readonly historialService: HistorialService) {}

  @Get()
  @ApiOperation({
    summary:
      'Historial de cambios: de una entidad concreta (entidad + entidadId) o los últimos 100',
  })
  @ApiQuery({
    name: 'entidad',
    required: false,
    enum: [...TABLAS_CON_HISTORIAL],
  })
  @ApiQuery({ name: 'entidadId', required: false, type: Number })
  find(
    @Query('entidad') entidad?: string,
    @Query('entidadId', new ParseIntPipe({ optional: true }))
    entidadId?: number,
  ) {
    if (entidad && !TABLAS_CON_HISTORIAL.has(entidad)) {
      throw new BadRequestException(
        `Entidad desconocida. Valores posibles: ${[...TABLAS_CON_HISTORIAL].join(', ')}`,
      );
    }
    if (entidadId !== undefined) {
      if (!entidad) {
        throw new BadRequestException('Indica la entidad junto con entidadId');
      }
      return this.historialService.deEntidad(entidad, entidadId);
    }
    return this.historialService.recientes(entidad);
  }
}
