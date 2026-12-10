import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectRepository } from '@nestjs/typeorm';
import {
  FindOptionsWhere,
  In,
  LessThan,
  MoreThan,
  Not,
  Repository,
} from 'typeorm';
import { Comida } from '../comidas/entities/comida.entity';
import { Habitacione } from '../habitaciones/entities/habitacione.entity';
import { CreateReservacioneDto } from './dto/create-reservacione.dto';
import { UpdateReservacioneDto } from './dto/update-reservacione.dto';
import { ComidaAsignada, Reservacione } from './entities/reservacione.entity';

type EstadoReserva = Reservacione['estado'];

/**
 * Estados que ocupan habitaciones y plazas del campamento.
 * Las reservas rechazadas (R) y canceladas (C) no bloquean nada.
 */
export const ESTADOS_QUE_OCUPAN: readonly EstadoReserva[] = ['P', 'A', 'F'];

/** Transiciones de estado permitidas. R, C y F son estados finales. */
const TRANSICIONES_PERMITIDAS: Record<EstadoReserva, EstadoReserva[]> = {
  P: ['A', 'R', 'C'],
  A: ['C', 'F'],
  R: [],
  C: [],
  F: [],
};

/** Normaliza una fecha (string ISO o Date) a 'YYYY-MM-DD'. */
function toDia(fecha: string | Date): string {
  return fecha instanceof Date
    ? fecha.toISOString().slice(0, 10)
    : String(fecha).slice(0, 10);
}

/**
 * Las estancias se modelan como intervalos semiabiertos [fechaInicio, fechaFin):
 * el día de fechaFin es el de salida y no ocupa noche. Por eso una reserva que
 * termina el día X y otra que empieza el día X NO se solapan (check-out y
 * check-in el mismo día están permitidos).
 */
function seSolapan(
  inicioA: string,
  finA: string,
  inicioB: string,
  finB: string,
): boolean {
  return inicioA < finB && inicioB < finA;
}

@Injectable()
export class ReservacionesService {
  constructor(
    @InjectRepository(Reservacione)
    private readonly reservacionRepository: Repository<Reservacione>,
    @InjectRepository(Comida)
    private readonly comidaRepository: Repository<Comida>,
    @InjectRepository(Habitacione)
    private readonly habitacionRepository: Repository<Habitacione>,
    private readonly configService: ConfigService,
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

  private async resolveHabitaciones(
    ids: number[] = [],
  ): Promise<Habitacione[]> {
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

  /**
   * Comprueba fechas y duplicados de las comidas asignadas. El tipo de menú,
   * el orden del día y el id de la comida ya los valida el DTO.
   */
  private validateComidasAsignadas(
    comidasAsignadas: ComidaAsignada[] = [],
    fechaInicio: string,
    fechaFin: string,
  ): void {
    const fechaInicioDate = new Date(fechaInicio);
    const fechaFinDate = new Date(fechaFin);
    const seen = new Set<string>();

    for (const asignacion of comidasAsignadas) {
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

  /**
   * Verifica que cada comida asignada coincida con su tipo de menú usando las
   * comidas ya cargadas por resolveComidas (sin consultas adicionales).
   */
  private resolveComidasAsignadas(
    comidasAsignadas: ComidaAsignada[] = [],
    comidas: Comida[],
  ): ComidaAsignada[] {
    const porId = new Map(comidas.map((comida) => [comida.id, comida]));

    return comidasAsignadas.map((asignacion) => {
      const comida = porId.get(asignacion.comidaId);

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

      return {
        fecha: asignacion.fecha,
        tipoMenu: asignacion.tipoMenu,
        ordenDia: asignacion.ordenDia,
        comidaId: comida.id,
      };
    });
  }

  /**
   * Rechaza comidas o habitaciones inactivas. `idsPermitidos` son los que la
   * reserva ya tenía: se pueden conservar aunque se hayan desactivado después.
   */
  private validateActivos(
    comidas: Comida[],
    habitaciones: Habitacione[],
    comidasPrevias: number[] = [],
    habitacionesPrevias: number[] = [],
  ): void {
    const comidaInactiva = comidas.find(
      (comida) => !comida.activo && !comidasPrevias.includes(comida.id),
    );
    if (comidaInactiva) {
      throw new BadRequestException(
        `La comida "${comidaInactiva.nombre}" (id ${comidaInactiva.id}) está inactiva y no se puede reservar`,
      );
    }

    const habitacionInactiva = habitaciones.find(
      (habitacion) =>
        !habitacion.activo && !habitacionesPrevias.includes(habitacion.id),
    );
    if (habitacionInactiva) {
      throw new BadRequestException(
        `La habitación "${habitacionInactiva.nombre}" (id ${habitacionInactiva.id}) está inactiva y no se puede reservar`,
      );
    }
  }

  private validateTransicion(
    origen: EstadoReserva,
    destino: EstadoReserva,
  ): void {
    if (origen === destino) {
      return;
    }

    if (!TRANSICIONES_PERMITIDAS[origen]?.includes(destino)) {
      throw new BadRequestException(
        `No se puede cambiar el estado de la reserva de ${origen} a ${destino}`,
      );
    }
  }

  /**
   * Reservas en estados que ocupan cuyas fechas se solapan con [inicio, fin).
   * La consulta filtra de forma amplia y el filtro exacto se hace en memoria
   * con las fechas normalizadas a 'YYYY-MM-DD'.
   */
  private async findReservasSolapadas(
    inicio: string,
    fin: string,
    excluirId?: number,
  ): Promise<Reservacione[]> {
    const where: FindOptionsWhere<Reservacione> = {
      estado: In([...ESTADOS_QUE_OCUPAN]),
      fechaInicio: LessThan(fin),
      fechaFin: MoreThan(inicio),
    };
    if (excluirId !== undefined) {
      where.id = Not(excluirId);
    }

    const candidatas = await this.reservacionRepository.find({
      where,
      relations: { habitaciones: true },
    });

    return candidatas.filter((reserva) =>
      seSolapan(
        inicio,
        fin,
        toDia(reserva.fechaInicio),
        toDia(reserva.fechaFin),
      ),
    );
  }

  private validateHabitacionesLibres(
    habitaciones: Habitacione[],
    solapadas: Reservacione[],
  ): void {
    for (const habitacion of habitaciones) {
      const choque = solapadas.find((reserva) =>
        (reserva.habitaciones ?? []).some((h) => h.id === habitacion.id),
      );
      if (choque) {
        throw new ConflictException(
          `La habitación "${habitacion.nombre}" (id ${habitacion.id}) ya está ocupada por la reserva ${choque.id} (${choque.nombreIglesia}, del ${toDia(choque.fechaInicio)} al ${toDia(choque.fechaFin)})`,
        );
      }
    }
  }

  /**
   * La suma de personas de las reservas que ocupan no puede superar la
   * capacidad total del campamento en ningún día de [inicio, fin). La
   * ocupación solo puede subir cuando empieza una reserva, así que basta con
   * revisar el día de inicio de la nueva y el de cada reserva solapada.
   */
  private validateCapacidad(
    inicio: string,
    fin: string,
    cantPersonas: number,
    solapadas: Reservacione[],
  ): void {
    const capacidad = Number(
      this.configService.get<number>('campamento.capacidadMaximaTotal'),
    );
    if (!Number.isFinite(capacidad) || capacidad <= 0) {
      return; // Sin capacidad configurada no se aplica límite.
    }

    const dias = new Set<string>([inicio]);
    for (const reserva of solapadas) {
      const inicioReserva = toDia(reserva.fechaInicio);
      if (inicioReserva > inicio && inicioReserva < fin) {
        dias.add(inicioReserva);
      }
    }

    for (const dia of [...dias].sort()) {
      const ocupadas = solapadas
        .filter(
          (reserva) =>
            toDia(reserva.fechaInicio) <= dia && dia < toDia(reserva.fechaFin),
        )
        .reduce((total, reserva) => total + reserva.cantPersonas, 0);

      if (ocupadas + cantPersonas > capacidad) {
        throw new ConflictException(
          `Se supera la capacidad máxima del campamento (${capacidad} personas) el día ${dia}: ya hay ${ocupadas} personas reservadas y esta reserva añade ${cantPersonas}`,
        );
      }
    }
  }

  private async validateDisponibilidad(params: {
    fechaInicio: string;
    fechaFin: string;
    cantPersonas: number;
    habitaciones: Habitacione[];
    comprobarHabitaciones: boolean;
    comprobarCapacidad: boolean;
    excluirId?: number;
  }): Promise<void> {
    if (!params.comprobarHabitaciones && !params.comprobarCapacidad) {
      return;
    }

    const inicio = toDia(params.fechaInicio);
    const fin = toDia(params.fechaFin);
    const solapadas = await this.findReservasSolapadas(
      inicio,
      fin,
      params.excluirId,
    );

    if (params.comprobarHabitaciones) {
      this.validateHabitacionesLibres(params.habitaciones, solapadas);
    }
    if (params.comprobarCapacidad) {
      this.validateCapacidad(inicio, fin, params.cantPersonas, solapadas);
    }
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

    if (
      new Date(createReservacioneDto.fechaInicio) >=
      new Date(createReservacioneDto.fechaFin)
    ) {
      throw new BadRequestException(
        'La fecha de fin debe ser posterior a la de inicio',
      );
    }

    const estado = createReservacioneDto.estado ?? 'P';
    if (estado !== 'P') {
      throw new BadRequestException(
        `Una reserva nueva solo puede crearse en estado P (pendiente), no en ${estado}`,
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
    const comidasAsignadas = this.resolveComidasAsignadas(
      createReservacioneDto.comidasAsignadas ?? [],
      comidas,
    );
    const habitaciones = await this.resolveHabitaciones(
      createReservacioneDto.habitacionesIds ?? [],
    );

    this.validateActivos(comidas, habitaciones);

    await this.validateDisponibilidad({
      fechaInicio: createReservacioneDto.fechaInicio,
      fechaFin: createReservacioneDto.fechaFin,
      cantPersonas: createReservacioneDto.cantPersonas,
      habitaciones,
      comprobarHabitaciones: habitaciones.length > 0,
      comprobarCapacidad: true,
    });

    const reserva = this.reservacionRepository.create({
      nombreIglesia: createReservacioneDto.nombreIglesia.trim(),
      nombreContacto: createReservacioneDto.nombreContacto.trim(),
      telefonoContacto: createReservacioneDto.telefonoContacto.trim(),
      emailContacto: createReservacioneDto.emailContacto?.trim(),
      fechaInicio: createReservacioneDto.fechaInicio,
      fechaFin: createReservacioneDto.fechaFin,
      cantPersonas: createReservacioneDto.cantPersonas,
      observaciones: createReservacioneDto.observaciones?.trim(),
      estado,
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

    this.validateTransicion(actual.estado, estado);

    this.validateComidasAsignadas(
      updateReservacioneDto.comidasAsignadas ?? actual.comidasAsignadas ?? [],
      fechaInicio,
      fechaFin,
    );

    const comidasPrevias = (actual.comidas ?? []).map((c) => c.id);
    const habitacionesPrevias = (actual.habitaciones ?? []).map((h) => h.id);

    const comidaIds = Array.from(
      new Set([
        ...(updateReservacioneDto.comidasIds ?? comidasPrevias),
        ...(
          updateReservacioneDto.comidasAsignadas ??
          actual.comidasAsignadas ??
          []
        ).map((asignacion) => asignacion.comidaId),
      ]),
    );

    const comidas =
      updateReservacioneDto.comidasIds !== undefined ||
      updateReservacioneDto.comidasAsignadas !== undefined
        ? await this.resolveComidas(comidaIds)
        : actual.comidas;
    const comidasAsignadas =
      updateReservacioneDto.comidasAsignadas !== undefined
        ? this.resolveComidasAsignadas(
            updateReservacioneDto.comidasAsignadas,
            comidas,
          )
        : actual.comidasAsignadas;
    const habitaciones =
      updateReservacioneDto.habitacionesIds !== undefined
        ? await this.resolveHabitaciones(updateReservacioneDto.habitacionesIds)
        : actual.habitaciones;

    this.validateActivos(
      comidas ?? [],
      habitaciones ?? [],
      comidasPrevias,
      habitacionesPrevias,
    );

    // Solo se revisa disponibilidad si la reserva sigue ocupando y cambia algo
    // que afecte a la ocupación; así editar datos de contacto no falla por
    // conflictos antiguos que ya existieran en la base de datos.
    const ocupa = ESTADOS_QUE_OCUPAN.includes(estado);
    const fechasCambian =
      toDia(fechaInicio) !== toDia(actual.fechaInicio) ||
      toDia(fechaFin) !== toDia(actual.fechaFin);
    const idsHabitaciones = (habitaciones ?? []).map((h) => h.id);
    const habitacionesCambian =
      idsHabitaciones.length !== habitacionesPrevias.length ||
      idsHabitaciones.some((hid) => !habitacionesPrevias.includes(hid));

    await this.validateDisponibilidad({
      fechaInicio,
      fechaFin,
      cantPersonas,
      habitaciones: habitaciones ?? [],
      comprobarHabitaciones:
        ocupa &&
        idsHabitaciones.length > 0 &&
        (fechasCambian || habitacionesCambian),
      comprobarCapacidad:
        ocupa && (fechasCambian || cantPersonas !== actual.cantPersonas),
      excluirId: actual.id,
    });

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
