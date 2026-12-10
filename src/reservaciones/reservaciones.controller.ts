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
  @ApiOperation({ summary: 'Actualizar una reserva' })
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
  @ApiOperation({ summary: 'Eliminar una reserva' })
  @ApiParam({ name: 'id', type: Number })
  remove(@Param('id', ParseIntPipe) id: number) {
    return this.reservacionesService.remove(id);
  }
}
