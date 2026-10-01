import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseIntPipe,
  Patch,
  Post,
} from '@nestjs/common';
import {
  ApiBody,
  ApiOperation,
  ApiParam,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';
import { HabitacionesService } from './habitaciones.service';
import { CreateHabitacioneDto } from './dto/create-habitacione.dto';
import { UpdateHabitacioneDto } from './dto/update-habitacione.dto';

@ApiTags('habitaciones')
@Controller('habitaciones')
export class HabitacionesController {
  constructor(private readonly habitacionesService: HabitacionesService) {}

  @Post()
  @ApiOperation({ summary: 'Crear una habitación' })
  @ApiBody({ type: CreateHabitacioneDto })
  @ApiResponse({ status: 201, description: 'Habitación creada' })
  create(@Body() createHabitacioneDto: CreateHabitacioneDto) {
    return this.habitacionesService.create(createHabitacioneDto);
  }

  @Get()
  @ApiOperation({ summary: 'Listar todas las habitaciones' })
  @ApiResponse({ status: 200, description: 'Lista de habitaciones' })
  findAll() {
    return this.habitacionesService.findAll();
  }

  @Get(':id')
  @ApiOperation({ summary: 'Obtener una habitación por ID' })
  @ApiParam({ name: 'id', type: Number })
  findOne(@Param('id', ParseIntPipe) id: number) {
    return this.habitacionesService.findOne(id);
  }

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

  @Delete(':id')
  @ApiOperation({ summary: 'Eliminar una habitación' })
  @ApiParam({ name: 'id', type: Number })
  remove(@Param('id', ParseIntPipe) id: number) {
    return this.habitacionesService.remove(id);
  }
}
