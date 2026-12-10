import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  ParseIntPipe,
  Patch,
  Post,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiBody,
  ApiOperation,
  ApiParam,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';
import { Roles } from '../auth/decorators/roles.decorator';
import { GESTION, SOLO_ADMIN, TODOS_LOS_ROLES } from '../auth/roles';
import { ReservacionesService } from './reservaciones.service';
import { CreateReservacioneDto } from './dto/create-reservacione.dto';
import { UpdateReservacioneDto } from './dto/update-reservacione.dto';
import { AprobarReservaDto, MotivoEstadoDto } from './dto/cambio-estado.dto';

@ApiBearerAuth()
@ApiTags('reservaciones')
@Controller('reservaciones')
export class ReservacionesController {
  constructor(private readonly reservacionesService: ReservacionesService) {}

  @Roles(...GESTION)
  @Post()
  @ApiOperation({ summary: 'Crear una reserva' })
  @ApiBody({ type: CreateReservacioneDto })
  @ApiResponse({ status: 201, description: 'Reserva creada' })
  create(@Body() createReservacioneDto: CreateReservacioneDto) {
    return this.reservacionesService.create(createReservacioneDto);
  }

  @Roles(...TODOS_LOS_ROLES)
  @Get()
  @ApiOperation({ summary: 'Listar todas las reservas' })
  @ApiResponse({ status: 200, description: 'Lista de reservas' })
  findAll() {
    return this.reservacionesService.findAll();
  }

  @Roles(...TODOS_LOS_ROLES)
  @Get(':id')
  @ApiOperation({ summary: 'Obtener una reserva por ID' })
  @ApiParam({ name: 'id', type: Number })
  findOne(@Param('id', ParseIntPipe) id: number) {
    return this.reservacionesService.findOne(id);
  }

  @Roles(...GESTION)
  @Patch(':id')
  @ApiOperation({
    summary:
      'Actualizar datos de una reserva pendiente o aprobada que no ha terminado',
    description:
      'El estado no se cambia aquí. Las habitaciones y comidas que ya estaban conservan su precio; las nuevas toman el vigente.',
  })
  @ApiParam({ name: 'id', type: Number })
  @ApiBody({ type: UpdateReservacioneDto })
  update(
    @Param('id', ParseIntPipe) id: number,
    @Body() updateReservacioneDto: UpdateReservacioneDto,
  ) {
    return this.reservacionesService.update(id, updateReservacioneDto);
  }

  @Roles(...SOLO_ADMIN)
  @Delete(':id')
  @ApiOperation({
    summary:
      'Eliminar una reserva (borrado lógico: se conserva con su historial)',
  })
  @ApiParam({ name: 'id', type: Number })
  remove(@Param('id', ParseIntPipe) id: number) {
    return this.reservacionesService.remove(id);
  }

  @Roles(...TODOS_LOS_ROLES)
  @Get(':id/conflictos')
  @ApiOperation({
    summary:
      'Reservas pendientes, aprobadas o finalizadas cuyas fechas se cruzan con esta',
  })
  @ApiParam({ name: 'id', type: Number })
  conflictos(@Param('id', ParseIntPipe) id: number) {
    return this.reservacionesService.conflictos(id);
  }

  @Roles(...GESTION)
  @Get(':id/historial')
  @ApiOperation({
    summary:
      'Historial completo de la reserva: cambios de datos, estado, habitaciones, comidas y precios',
  })
  @ApiParam({ name: 'id', type: Number })
  historial(@Param('id', ParseIntPipe) id: number) {
    return this.reservacionesService.historial(id);
  }

  @Roles(...GESTION)
  @Post(':id/aprobar')
  @HttpCode(200)
  @ApiOperation({
    summary:
      'Aprobar una solicitud pendiente (solo una reserva aprobada por fecha)',
    description:
      'Falla con 409 si otra reserva aprobada o finalizada ocupa alguna de las fechas. Las solicitudes pendientes que se cruzan y vienen en rechazarIds se rechazan; las demás quedan pendientes y bloqueadas.',
  })
  @ApiParam({ name: 'id', type: Number })
  @ApiBody({ type: AprobarReservaDto, required: false })
  aprobar(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: AprobarReservaDto,
  ) {
    return this.reservacionesService.aprobar(id, dto ?? {});
  }

  @Roles(...GESTION)
  @Post(':id/rechazar')
  @HttpCode(200)
  @ApiOperation({ summary: 'Rechazar una solicitud pendiente' })
  @ApiParam({ name: 'id', type: Number })
  @ApiBody({ type: MotivoEstadoDto })
  rechazar(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: MotivoEstadoDto,
  ) {
    return this.reservacionesService.rechazar(id, dto.motivo);
  }

  @Roles(...GESTION)
  @Post(':id/cancelar')
  @HttpCode(200)
  @ApiOperation({
    summary: 'Cancelar una reserva pendiente o aprobada que no ha terminado',
  })
  @ApiParam({ name: 'id', type: Number })
  @ApiBody({ type: MotivoEstadoDto })
  cancelar(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: MotivoEstadoDto,
  ) {
    return this.reservacionesService.cancelar(id, dto.motivo);
  }

  @Roles(...GESTION)
  @Post(':id/finalizar')
  @HttpCode(200)
  @ApiOperation({
    summary: 'Marcar como finalizada una reserva aprobada ya iniciada',
  })
  @ApiParam({ name: 'id', type: Number })
  finalizar(@Param('id', ParseIntPipe) id: number) {
    return this.reservacionesService.finalizar(id);
  }
}
