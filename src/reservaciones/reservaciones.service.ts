import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, Repository } from 'typeorm';
import { Comida } from '../comidas/entities/comida.entity';
import { Habitacione } from '../habitaciones/entities/habitacione.entity';
import { CreateReservacioneDto } from './dto/create-reservacione.dto';
import { UpdateReservacioneDto } from './dto/update-reservacione.dto';
import { Reservacione } from './entities/reservacione.entity';

@Injectable()
export class ReservacionesService {
  constructor(
    @InjectRepository(Reservacione)
    private readonly reservacionRepository: Repository<Reservacione>,
    @InjectRepository(Comida)
    private readonly comidaRepository: Repository<Comida>,
    @InjectRepository(Habitacione)
    private readonly habitacionRepository: Repository<Habitacione>,
  ) {}

  private async resolveComidas(ids: number[] = []): Promise<Comida[]> {
    if (!ids.length) {
      return [];
    }

    const comidas = await this.comidaRepository.findBy({ id: In(ids) });
    if (comidas.length !== ids.length) {
      const idsEncontrados = comidas.map((comida) => comida.id);
      const missing = ids.find((id) => !idsEncontrados.includes(id));
      throw new NotFoundException(
        `No se encontró la comida con id ${missing ?? ids[0]}`,
      );
    }

    return comidas;
  }

  private async resolveHabitaciones(ids: number[] = []): Promise<Habitacione[]> {
    if (!ids.length) {
      return [];
    }

    const habitaciones = await this.habitacionRepository.findBy({
      id: In(ids),
    });
    if (habitaciones.length !== ids.length) {
      const idsEncontrados = habitaciones.map((habitacion) => habitacion.id);
      const missing = ids.find((id) => !idsEncontrados.includes(id));
      throw new NotFoundException(
        `No se encontró la habitación con id ${missing ?? ids[0]}`,
      );
    }

    return habitaciones;
  }

  private validateComidasAsignadas(
    comidasAsignadas: Array<{
      fecha: string;
      tipoMenu: 'D' | 'M' | 'C';
      ordenDia: number;
      comidaId: number;
    }> = [],
    fechaInicio: string,
    fechaFin: string,
  ): void {
    const fechaInicioDate = new Date(fechaInicio);
    const fechaFinDate = new Date(fechaFin);
    const seen = new Set<string>();

    for (const asignacion of comidasAsignadas) {
      if (!['D', 'M', 'C'].includes(asignacion.tipoMenu)) {
        throw new BadRequestException(
          `El tipo de comida ${asignacion.tipoMenu} no es válido`,
        );
      }

      if (
        !Number.isInteger(asignacion.ordenDia) ||
        asignacion.ordenDia <= 0
      ) {
        throw new BadRequestException(
          'El orden del día debe ser un entero mayor a cero',
        );
      }

      if (
        !Number.isInteger(asignacion.comidaId) ||
        asignacion.comidaId <= 0
      ) {
        throw new BadRequestException(
          'El id de la comida debe ser un entero mayor a cero',
        );
      }

      const fechaAsignacion = new Date(asignacion.fecha);
      if (fechaAsignacion < fechaInicioDate || fechaAsignacion > fechaFinDate) {
        throw new BadRequestException(
          `La comida asignada en la fecha ${asignacion.fecha} debe estar dentro del rango de la reserva`,
        );
      }

      const clave = `${asignacion.fecha}-${asignacion.tipoMenu}-${asignacion.ordenDia}`;
      if (seen.has(clave)) {
        throw new BadRequestException(
          `La combinación fecha/tipo/orden ${clave} está duplicada`,
        );
      }
      seen.add(clave);
    }
  }

  private async resolveComidasAsignadas(
    comidasAsignadas: Array<{
      fecha: string;
      tipoMenu: 'D' | 'M' | 'C';
      ordenDia: number;
      comidaId: number;
    }> = [],
  ): Promise<Array<{
    fecha: string;
    tipoMenu: 'D' | 'M' | 'C';
    ordenDia: number;
    comidaId: number;
  }>> {
    const asignacionesValidas = [] as Array<{
      fecha: string;
      tipoMenu: 'D' | 'M' | 'C';
      ordenDia: number;
      comidaId: number;
    }>;

    for (const asignacion of comidasAsignadas) {
      const comida = await this.comidaRepository.findOne({
        where: { id: asignacion.comidaId },
      });

      if (!comida) {
        throw new NotFoundException(
          `No se encontró la comida con id ${asignacion.comidaId}`,
        );
      }

      if (comida.tipoMenu !== asignacion.tipoMenu) {
        throw new BadRequestException(
          `La comida ${comida.id} no coincide con el tipo ${asignacion.tipoMenu}`,
        );
      }

      asignacionesValidas.push({
        fecha: asignacion.fecha,
        tipoMenu: asignacion.tipoMenu,
        ordenDia: asignacion.ordenDia,
        comidaId: comida.id,
      });
    }

    return asignacionesValidas;
  }

  async create(
    createReservacioneDto: CreateReservacioneDto,
  ): Promise<Reservacione> {
    if (
      !createReservacioneDto.nombreIglesia ||
      !createReservacioneDto.nombreIglesia.trim()
    ) {
      throw new BadRequestException('El nombre de la iglesia es obligatorio');
    }

    if (
      !createReservacioneDto.nombreContacto ||
      !createReservacioneDto.nombreContacto.trim()
    ) {
      throw new BadRequestException('El nombre del contacto es obligatorio');
    }

    if (
      !createReservacioneDto.telefonoContacto ||
      !createReservacioneDto.telefonoContacto.trim()
    ) {
      throw new BadRequestException('El teléfono de contacto es obligatorio');
    }

    if (
      !createReservacioneDto.cantPersonas ||
      createReservacioneDto.cantPersonas < 80
    ) {
      throw new BadRequestException(
        'La cantidad mínima de participantes es 80',
      );
    }

    if (!createReservacioneDto.fechaInicio || !createReservacioneDto.fechaFin) {
      throw new BadRequestException(
        'Las fechas de inicio y fin son obligatorias',
      );
    }

    if (
      new Date(createReservacioneDto.fechaInicio) >=
      new Date(createReservacioneDto.fechaFin)
    ) {
      throw new BadRequestException(
        'La fecha de fin debe ser posterior a la de inicio',
      );
    }

    this.validateComidasAsignadas(
      createReservacioneDto.comidasAsignadas ?? [],
      createReservacioneDto.fechaInicio,
      createReservacioneDto.fechaFin,
    );

    const comidaIds = Array.from(
      new Set([
        ...(createReservacioneDto.comidasIds ?? []),
        ...(createReservacioneDto.comidasAsignadas ?? []).map(
          (asignacion) => asignacion.comidaId,
        ),
      ]),
    );

    const comidas = await this.resolveComidas(comidaIds);
    const comidasAsignadas = await this.resolveComidasAsignadas(
      createReservacioneDto.comidasAsignadas ?? [],
    );
    const habitaciones = await this.resolveHabitaciones(
      createReservacioneDto.habitacionesIds ?? [],
    );

    const reserva = this.reservacionRepository.create({
      nombreIglesia: createReservacioneDto.nombreIglesia.trim(),
      nombreContacto: createReservacioneDto.nombreContacto.trim(),
      telefonoContacto: createReservacioneDto.telefonoContacto.trim(),
      emailContacto: createReservacioneDto.emailContacto?.trim(),
      fechaInicio: createReservacioneDto.fechaInicio,
      fechaFin: createReservacioneDto.fechaFin,
      cantPersonas: createReservacioneDto.cantPersonas,
      observaciones: createReservacioneDto.observaciones?.trim(),
      estado: createReservacioneDto.estado ?? 'P',
      comidas,
      habitaciones,
      comidasAsignadas,
    });

    return this.reservacionRepository.save(reserva);
  }

  async findAll(): Promise<Reservacione[]> {
    return this.reservacionRepository.find({
      relations: {
        comidas: true,
        habitaciones: true,
      },
      order: { id: 'ASC' },
    });
  }

  async findOne(id: number): Promise<Reservacione> {
    const reserva = await this.reservacionRepository.findOne({
      where: { id },
      relations: {
        comidas: true,
        habitaciones: true,
      },
    });

    if (!reserva) {
      throw new NotFoundException(`No se encontró la reserva con id ${id}`);
    }

    return reserva;
  }

  async update(
    id: number,
    updateReservacioneDto: UpdateReservacioneDto,
  ): Promise<Reservacione> {
    const actual = await this.findOne(id);
    const nombreIglesia =
      updateReservacioneDto.nombreIglesia ?? actual.nombreIglesia;
    const nombreContacto =
      updateReservacioneDto.nombreContacto ?? actual.nombreContacto;
    const telefonoContacto =
      updateReservacioneDto.telefonoContacto ?? actual.telefonoContacto;
    const emailContacto =
      updateReservacioneDto.emailContacto ?? actual.emailContacto;
    const fechaInicio = updateReservacioneDto.fechaInicio ?? actual.fechaInicio;
    const fechaFin = updateReservacioneDto.fechaFin ?? actual.fechaFin;
    const cantPersonas =
      updateReservacioneDto.cantPersonas ?? actual.cantPersonas;
    const observaciones =
      updateReservacioneDto.observaciones ?? actual.observaciones;
    const estado = updateReservacioneDto.estado ?? actual.estado;

    if (!nombreIglesia || !nombreIglesia.trim()) {
      throw new BadRequestException('El nombre de la iglesia es obligatorio');
    }

    if (!nombreContacto || !nombreContacto.trim()) {
      throw new BadRequestException('El nombre del contacto es obligatorio');
    }

    if (!telefonoContacto || !telefonoContacto.trim()) {
      throw new BadRequestException('El teléfono de contacto es obligatorio');
    }

    if (cantPersonas < 80) {
      throw new BadRequestException(
        'La cantidad mínima de participantes es 80',
      );
    }

    if (new Date(fechaInicio) >= new Date(fechaFin)) {
      throw new BadRequestException(
        'La fecha de fin debe ser posterior a la de inicio',
      );
    }

    this.validateComidasAsignadas(
      updateReservacioneDto.comidasAsignadas ?? actual.comidasAsignadas ?? [],
      fechaInicio,
      fechaFin,
    );

    const comidaIds = Array.from(
      new Set([
        ...((updateReservacioneDto.comidasIds ?? actual.comidas?.map((c) => c.id) ?? [])),
        ...((updateReservacioneDto.comidasAsignadas ?? actual.comidasAsignadas ?? []).map(
          (asignacion) => asignacion.comidaId,
        )),
      ]),
    );

    const comidas =
      updateReservacioneDto.comidasIds !== undefined ||
      updateReservacioneDto.comidasAsignadas !== undefined
        ? await this.resolveComidas(comidaIds)
        : actual.comidas;
    const comidasAsignadas =
      updateReservacioneDto.comidasAsignadas !== undefined
        ? await this.resolveComidasAsignadas(updateReservacioneDto.comidasAsignadas)
        : actual.comidasAsignadas;
    const habitaciones =
      updateReservacioneDto.habitacionesIds !== undefined
        ? await this.resolveHabitaciones(updateReservacioneDto.habitacionesIds)
        : actual.habitaciones;

    const payload = this.reservacionRepository.merge(actual, {
      nombreIglesia: nombreIglesia.trim(),
      nombreContacto: nombreContacto.trim(),
      telefonoContacto: telefonoContacto.trim(),
      emailContacto: emailContacto?.trim(),
      fechaInicio,
      fechaFin,
      cantPersonas,
      observaciones: observaciones?.trim(),
      estado,
      comidas,
      habitaciones,
      comidasAsignadas,
    });

    return this.reservacionRepository.save(payload);
  }

  async remove(id: number): Promise<{ deleted: boolean }> {
    const result = await this.reservacionRepository.delete(id);

    if (!result.affected || result.affected === 0) {
      throw new NotFoundException(`No se encontró la reserva con id ${id}`);
    }

    return { deleted: true };
  }
}
