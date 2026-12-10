import { Controller, Get } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Roles } from '../auth/decorators/roles.decorator';
import { SOLO_ADMIN } from '../auth/roles';
import { AuditoriaService } from './auditoria.service';

@ApiBearerAuth()
@Roles(...SOLO_ADMIN)
@ApiTags('auditoria')
@Controller('auditoria')
export class AuditoriaController {
  constructor(private readonly auditoriaService: AuditoriaService) {}

  @Get()
  @ApiOperation({ summary: 'Obtener el historial de acciones del sistema' })
  findAll() {
    return this.auditoriaService.findAll();
  }
}
