import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseIntPipe,
  Patch,
  ParseFloatPipe,
  Post,
  Query,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiBody,
  ApiOperation,
  ApiParam,
  ApiQuery,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';
import { Roles } from '../auth/decorators/roles.decorator';
import { GESTION, SOLO_ADMIN, TODOS_LOS_ROLES } from '../auth/roles';
import { HabitacionesService } from './habitaciones.service';
import { CreateHabitacioneDto } from './dto/create-habitacione.dto';
import { UpdateHabitacioneDto } from './dto/update-habitacione.dto';

@ApiBearerAuth()
@ApiTags('habitaciones')
@Controller('habitaciones')
export class HabitacionesController {
  constructor(private readonly habitacionesService: HabitacionesService) {}

  @Roles(...SOLO_ADMIN)
  @Post()
  @ApiOperation({ summary: 'Crear una habitación' })
  @ApiBody({ type: CreateHabitacioneDto })
  @ApiResponse({ status: 201, description: 'Habitación creada' })
  create(@Body() createHabitacioneDto: CreateHabitacioneDto) {
    return this.habitacionesService.create(createHabitacioneDto);
  }

  @Roles(...TODOS_LOS_ROLES)
  @Get()
  @ApiOperation({ summary: 'Listar todas las habitaciones' })
  @ApiResponse({ status: 200, description: 'Lista de habitaciones' })
  findAll() {
    return this.habitacionesService.findAll();
  }

  @Roles(...TODOS_LOS_ROLES)
  @Get(':id')
  @ApiOperation({ summary: 'Obtener una habitación por ID' })
  @ApiParam({ name: 'id', type: Number })
  findOne(@Param('id', ParseIntPipe) id: number) {
    return this.habitacionesService.findOne(id);
  }

  @Roles(...SOLO_ADMIN)
  @Patch(':id')
  @ApiOperation({ summary: 'Actualizar una habitación' })
  @ApiParam({ name: 'id', type: Number })
  @ApiBody({ type: UpdateHabitacioneDto })
  update(
    @Param('id', ParseIntPipe) id: number,
    @Body() updateHabitacioneDto: UpdateHabitacioneDto,
  ) {
    return this.habitacionesService.update(id, updateHabitacioneDto);
  }

  @Roles(...SOLO_ADMIN)
  @Delete(':id')
  @ApiOperation({ summary: 'Eliminar una habitación' })
  @ApiParam({ name: 'id', type: Number })
  remove(@Param('id', ParseIntPipe) id: number) {
    return this.habitacionesService.remove(id);
  }

  @Roles(...GESTION)
  @Get(':id/reservas-afectadas')
  @ApiOperation({
    summary: `Reservas actuales o futuras afectadas si la habitación pasa a costar ?precio`,
    description:
      'Úsalo antes de cambiar precioActual: para cada reserva listada hay que enviar en el PATCH si toma el precio nuevo o mantiene el anterior.',
  })
  @ApiParam({ name: 'id', type: Number })
  @ApiQuery({ name: 'precio', type: Number })
  reservasAfectadas(
    @Param('id', ParseIntPipe) id: number,
    @Query('precio', ParseFloatPipe) precio: number,
  ) {
    return this.habitacionesService.reservasAfectadas(id, precio);
  }

  @Roles(...TODOS_LOS_ROLES)
  @Get(':id/historial-precios')
  @ApiOperation({
    summary: `Cambios de precio de la habitación, con fecha, autor y motivo`,
  })
  @ApiParam({ name: 'id', type: Number })
  historialPrecios(@Param('id', ParseIntPipe) id: number) {
    return this.habitacionesService.historialPrecios(id);
  }
}
