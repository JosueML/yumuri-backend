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
import { ComidasService } from './comidas.service';
import { CreateComidaDto } from './dto/create-comida.dto';
import { UpdateComidaDto } from './dto/update-comida.dto';

@ApiBearerAuth()
@ApiTags('comidas')
@Controller('comidas')
export class ComidasController {
  constructor(private readonly comidasService: ComidasService) {}

  @Roles(...SOLO_ADMIN)
  @Post()
  @ApiOperation({ summary: 'Crear un ítem del menú' })
  @ApiBody({ type: CreateComidaDto })
  @ApiResponse({ status: 201, description: 'Ítem creado' })
  create(@Body() createComidaDto: CreateComidaDto) {
    return this.comidasService.create(createComidaDto);
  }

  @Roles(...TODOS_LOS_ROLES)
  @Get()
  @ApiOperation({ summary: 'Listar todos los ítems del menú' })
  @ApiResponse({ status: 200, description: 'Lista de comidas' })
  findAll() {
    return this.comidasService.findAll();
  }

  @Roles(...TODOS_LOS_ROLES)
  @Get(':id')
  @ApiOperation({ summary: 'Obtener un ítem por ID' })
  @ApiParam({ name: 'id', type: Number })
  @ApiResponse({ status: 200, description: 'Comida encontrada' })
  findOne(@Param('id', ParseIntPipe) id: number) {
    return this.comidasService.findOne(id);
  }

  @Roles(...SOLO_ADMIN)
  @Patch(':id')
  @ApiOperation({ summary: 'Actualizar un ítem del menú' })
  @ApiParam({ name: 'id', type: Number })
  @ApiBody({ type: UpdateComidaDto })
  update(
    @Param('id', ParseIntPipe) id: number,
    @Body() updateComidaDto: UpdateComidaDto,
  ) {
    return this.comidasService.update(id, updateComidaDto);
  }

  @Roles(...SOLO_ADMIN)
  @Delete(':id')
  @ApiOperation({ summary: 'Eliminar un ítem del menú' })
  @ApiParam({ name: 'id', type: Number })
  remove(@Param('id', ParseIntPipe) id: number) {
    return this.comidasService.remove(id);
  }

  @Roles(...GESTION)
  @Get(':id/reservas-afectadas')
  @ApiOperation({
    summary: `Reservas actuales o futuras afectadas si la comida pasa a costar ?precio`,
    description:
      'Úsalo antes de cambiar precioActual: para cada reserva listada hay que enviar en el PATCH si toma el precio nuevo o mantiene el anterior.',
  })
  @ApiParam({ name: 'id', type: Number })
  @ApiQuery({ name: 'precio', type: Number })
  reservasAfectadas(
    @Param('id', ParseIntPipe) id: number,
    @Query('precio', ParseFloatPipe) precio: number,
  ) {
    return this.comidasService.reservasAfectadas(id, precio);
  }

  @Roles(...TODOS_LOS_ROLES)
  @Get(':id/historial-precios')
  @ApiOperation({
    summary: `Cambios de precio de la comida, con fecha, autor y motivo`,
  })
  @ApiParam({ name: 'id', type: Number })
  historialPrecios(@Param('id', ParseIntPipe) id: number) {
    return this.comidasService.historialPrecios(id);
  }
}
