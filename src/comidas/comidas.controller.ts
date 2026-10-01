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
import { ComidasService } from './comidas.service';
import { CreateComidaDto } from './dto/create-comida.dto';
import { UpdateComidaDto } from './dto/update-comida.dto';

@ApiTags('comidas')
@Controller('comidas')
export class ComidasController {
  constructor(private readonly comidasService: ComidasService) {}

  @Post()
  @ApiOperation({ summary: 'Crear un ítem del menú' })
  @ApiBody({ type: CreateComidaDto })
  @ApiResponse({ status: 201, description: 'Ítem creado' })
  create(@Body() createComidaDto: CreateComidaDto) {
    return this.comidasService.create(createComidaDto);
  }

  @Get()
  @ApiOperation({ summary: 'Listar todos los ítems del menú' })
  @ApiResponse({ status: 200, description: 'Lista de comidas' })
  findAll() {
    return this.comidasService.findAll();
  }

  @Get(':id')
  @ApiOperation({ summary: 'Obtener un ítem por ID' })
  @ApiParam({ name: 'id', type: Number })
  @ApiResponse({ status: 200, description: 'Comida encontrada' })
  findOne(@Param('id', ParseIntPipe) id: number) {
    return this.comidasService.findOne(id);
  }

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

  @Delete(':id')
  @ApiOperation({ summary: 'Eliminar un ítem del menú' })
  @ApiParam({ name: 'id', type: Number })
  remove(@Param('id', ParseIntPipe) id: number) {
    return this.comidasService.remove(id);
  }
}
