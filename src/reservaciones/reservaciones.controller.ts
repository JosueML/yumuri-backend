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
import { ReservacionesService } from './reservaciones.service';
import { CreateReservacioneDto } from './dto/create-reservacione.dto';
import { UpdateReservacioneDto } from './dto/update-reservacione.dto';

@ApiTags('reservaciones')
@Controller('reservaciones')
export class ReservacionesController {
  constructor(private readonly reservacionesService: ReservacionesService) {}

  @Post()
  @ApiOperation({ summary: 'Crear una reserva' })
  @ApiBody({ type: CreateReservacioneDto })
  @ApiResponse({ status: 201, description: 'Reserva creada' })
  create(@Body() createReservacioneDto: CreateReservacioneDto) {
    return this.reservacionesService.create(createReservacioneDto);
  }

  @Get()
  @ApiOperation({ summary: 'Listar todas las reservas' })
  @ApiResponse({ status: 200, description: 'Lista de reservas' })
  findAll() {
    return this.reservacionesService.findAll();
  }

  @Get(':id')
  @ApiOperation({ summary: 'Obtener una reserva por ID' })
  @ApiParam({ name: 'id', type: Number })
  findOne(@Param('id', ParseIntPipe) id: number) {
    return this.reservacionesService.findOne(id);
  }

  @Patch(':id')
  @ApiOperation({ summary: 'Actualizar una reserva' })
  @ApiParam({ name: 'id', type: Number })
  @ApiBody({ type: UpdateReservacioneDto })
  update(
    @Param('id', ParseIntPipe) id: number,
    @Body() updateReservacioneDto: UpdateReservacioneDto,
  ) {
    return this.reservacionesService.update(id, updateReservacioneDto);
  }

  @Delete(':id')
  @ApiOperation({ summary: 'Eliminar una reserva' })
  @ApiParam({ name: 'id', type: Number })
  remove(@Param('id', ParseIntPipe) id: number) {
    return this.reservacionesService.remove(id);
  }
}
