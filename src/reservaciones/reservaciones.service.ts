import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import {
  DataSource,
  EntityManager,
  In,
  LessThan,
  LessThanOrEqual,
  MoreThan,
  Not,
  QueryFailedError,
} from 'typeorm';
import { multiplicar, sumar } from '../common/dinero';
import { ConfiguracionCampamentoService } from '../config/configuracion-campamento.service';
import { hoy, noches, seSolapan, toDia } from '../common/fechas';
import { Comida } from '../comidas/entities/comida.entity';
import { NotificacionesService } from '../correo/notificaciones.service';
import { Habitacione } from '../habitaciones/entities/habitacione.entity';
import { conContexto, conMotivo } from '../historial/contexto';
import { HistorialCambio } from '../historial/historial-cambio.entity';
import { HistorialService } from '../historial/historial.service';
import { AprobarReservaDto } from './dto/cambio-estado.dto';
import {
  ComidaAsignadaDto,
  CreateReservacioneDto,
} from './dto/create-reservacione.dto';
import { UpdateReservacioneDto } from './dto/update-reservacione.dto';
import { ReservaComida } from './entities/reserva-comida.entity';
import { ReservaHabitacion } from './entities/reserva-habitacion.entity';
import { EstadoReserva, Reservacione } from './entities/reservacione.entity';
import { ESTADOS_ABIERTOS } from './precios-reserva.service';

/** Estados que ocupan el campamento en exclusiva: solo uno por fecha. */
export const ESTADOS_EXCLUSIVOS: EstadoReserva[] = ['A', 'F'];

/** Estados que cuentan como coincidencia en el modo `bloquear_todas`. */
export const ESTADOS_VIGENTES: EstadoReserva[] = ['P', 'A', 'F'];

/** Motivo que queda en el historial cuando el sistema finaliza una reserva. */
export const MOTIVO_FINALIZACION_AUTOMATICA = 'Finalización automática';

/** Opciones de creación y edición. */
export interface OpcionesReserva {
  /**
   * Petición del público: los errores de coincidencia no revelan datos de
   * otras reservas (ni ids, ni iglesias).
   */
  publico?: boolean;
}

export interface ResumenReserva {
  id: number;
  nombreIglesia: string;
  fechaInicio: string;
  fechaFin: string;
  estado: EstadoReserva;
}

export interface ResultadoAprobacion {
  reserva: Reservacione;
  rechazadas: number[];
  pendientesBloqueadas: ResumenReserva[];
}

const claveComida = (linea: {
  fecha: string;
  tipoMenu: string;
  ordenDia: number;
}) => `${toDia(linea.fecha)}|${linea.tipoMenu}|${linea.ordenDia}`;

function resumen(reserva: Reservacione): ResumenReserva {
  return {
    id: reserva.id,
    nombreIglesia: reserva.nombreIglesia,
    fechaInicio: toDia(reserva.fechaInicio),
    fechaFin: toDia(reserva.fechaFin),
    estado: reserva.estado,
  };
}

/** Violación de la restricción de exclusión de fechas en PostgreSQL. */
function esChoqueDeFechas(error: unknown): boolean {
  return (
    error instanceof QueryFailedError &&
    (error.driverError as { code?: string } | undefined)?.code === '23P01'
  );
}

/**
 * Reglas del negocio:
 * - Varias iglesias pueden solicitar (P) fechas que se cruzan, pero solo una
 *   reserva aprobada o finalizada (A/F) puede ocupar cada fecha.
 * - Cada habitación y comida de una reserva guarda el precio y las condiciones
 *   del momento en que se añadió.
 * - Una reserva terminada (fecha de salida pasada o F), rechazada o cancelada
 *   ya no se modifica.
 * - El estado cambia solo con aprobar, rechazar, cancelar y finalizar.
 */
@Injectable()
export class ReservacionesService {
  constructor(
    @InjectDataSource() private readonly dataSource: DataSource,
    private readonly historialService: HistorialService,
    private readonly configuracion: ConfiguracionCampamentoService,
    // Opcional: sin él (p. ej. en tests) no se envían correos.
    @Optional() private readonly notificaciones?: NotificacionesService,
  ) {}

  // ---------------------------------------------------------------- lectura

  async findAll(): Promise<Reservacione[]> {
    const reservas = await this.dataSource.getRepository(Reservacione).find({
      relations: { habitaciones: true, comidas: true },
      order: { id: 'ASC' },
    });
    return reservas.map((reserva) => this.conCostos(reserva));
  }

  async findOne(id: number, manager?: EntityManager): Promise<Reservacione> {
    const reserva = await this.cargar(manager ?? this.dataSource.manager, id);
    return this.conCostos(reserva);
  }

  /** Reservas no rechazadas ni canceladas cuyas fechas se cruzan con esta. */
  async conflictos(id: number): Promise<ResumenReserva[]> {
    const reserva = await this.cargar(this.dataSource.manager, id, false);
    const solapadas = await this.solapadas(
      this.dataSource.manager,
      reserva.fechaInicio,
      reserva.fechaFin,
      ['P', 'A', 'F'],
      reserva.id,
    );
    return solapadas.map(resumen);
  }

  async historial(id: number): Promise<HistorialCambio[]> {
    await this.cargar(this.dataSource.manager, id, false, true);
    return this.historialService.deReserva(id);
  }

  // ------------------------------------------------------- crear y editar

  async create(
    dto: CreateReservacioneDto,
    opciones: OpcionesReserva = {},
  ): Promise<Reservacione> {
    this.validarTextos(
      dto.nombreIglesia,
      dto.nombreContacto,
      dto.telefonoContacto,
    );
    this.validarFechas(dto.fechaInicio, dto.fechaFin, true);
    this.validarCapacidad(dto.cantPersonas);

    return this.dataSource.transaction(async (manager) => {
      await this.aplicarModoCoincidencias(
        manager,
        dto.fechaInicio,
        dto.fechaFin,
        undefined,
        opciones,
      );
      const habitaciones = await this.lineasHabitacion(
        manager,
        dto.habitacionesIds ?? [],
      );
      const comidas = await this.lineasComida(
        manager,
        dto.comidasAsignadas ?? [],
        dto.fechaInicio,
        dto.fechaFin,
      );

      const reserva = manager.create(Reservacione, {
        nombreIglesia: dto.nombreIglesia.trim(),
        nombreContacto: dto.nombreContacto.trim(),
        telefonoContacto: dto.telefonoContacto.trim(),
        emailContacto: dto.emailContacto?.trim() ?? null,
        fechaInicio: toDia(dto.fechaInicio),
        fechaFin: toDia(dto.fechaFin),
        cantPersonas: dto.cantPersonas,
        observaciones: dto.observaciones?.trim() ?? null,
        estado: 'P',
        habitaciones,
        comidas,
      });
      const guardada = await manager.save(reserva);
      return this.findOne(guardada.id, manager);
    });
  }

  async update(id: number, dto: UpdateReservacioneDto): Promise<Reservacione> {
    if (dto.estado !== undefined) {
      throw new BadRequestException(
        'El estado no se cambia con PATCH: usa POST /reservaciones/:id/aprobar, /rechazar, /cancelar o /finalizar',
      );
    }

    return this.dataSource.transaction(async (manager) => {
      const actual = await this.cargar(manager, id);
      this.asegurarAbierta(actual);

      const fechaInicio = toDia(dto.fechaInicio ?? actual.fechaInicio);
      const fechaFin = toDia(dto.fechaFin ?? actual.fechaFin);
      const fechasCambian =
        fechaInicio !== toDia(actual.fechaInicio) ||
        fechaFin !== toDia(actual.fechaFin);
      if (fechasCambian) {
        this.validarFechas(
          fechaInicio,
          fechaFin,
          fechaInicio !== toDia(actual.fechaInicio),
        );
      }

      const nombreIglesia = dto.nombreIglesia ?? actual.nombreIglesia;
      const nombreContacto = dto.nombreContacto ?? actual.nombreContacto;
      const telefonoContacto = dto.telefonoContacto ?? actual.telefonoContacto;
      this.validarTextos(nombreIglesia, nombreContacto, telefonoContacto);
      if (dto.cantPersonas !== undefined) {
        this.validarCapacidad(dto.cantPersonas);
      }

      if (fechasCambian) {
        if (actual.estado === 'A') {
          await this.asegurarFechasLibres(manager, fechaInicio, fechaFin, id);
        }
        await this.aplicarModoCoincidencias(manager, fechaInicio, fechaFin, id);
      }

      // Habitaciones: las que siguen conservan su precio; las nuevas toman el vigente.
      let habitaciones = actual.habitaciones;
      if (dto.habitacionesIds !== undefined) {
        const pedidas = new Set(dto.habitacionesIds);
        const quitar = habitaciones.filter((l) => !pedidas.has(l.habitacionId));
        const siguen = habitaciones.filter((l) => pedidas.has(l.habitacionId));
        const nuevasIds = dto.habitacionesIds.filter(
          (hid) => !siguen.some((l) => l.habitacionId === hid),
        );
        await manager.remove(quitar);
        habitaciones = [
          ...siguen,
          ...(await this.lineasHabitacion(manager, nuevasIds)),
        ];
      }

      // Plan de comidas: igual criterio, por turno (fecha + tipo + orden) y comida.
      let comidas = actual.comidas;
      if (dto.comidasAsignadas !== undefined) {
        const pedidas = new Map(
          dto.comidasAsignadas.map((a) => [claveComida(a), a]),
        );
        const siguen = comidas.filter(
          (l) => pedidas.get(claveComida(l))?.comidaId === l.comidaId,
        );
        const quitar = comidas.filter((l) => !siguen.includes(l));
        const nuevas = dto.comidasAsignadas.filter(
          (a) => !siguen.some((l) => claveComida(l) === claveComida(a)),
        );
        await manager.remove(quitar);
        comidas = [
          ...siguen,
          ...(await this.lineasComida(manager, nuevas, fechaInicio, fechaFin)),
        ];
        this.validarTurnosUnicos(comidas);
      }
      this.validarComidasEnRango(comidas, fechaInicio, fechaFin);

      Object.assign(actual, {
        nombreIglesia: nombreIglesia.trim(),
        nombreContacto: nombreContacto.trim(),
        telefonoContacto: telefonoContacto.trim(),
        emailContacto:
          dto.emailContacto !== undefined
            ? (dto.emailContacto?.trim() ?? null)
            : actual.emailContacto,
        observaciones:
          dto.observaciones !== undefined
            ? (dto.observaciones?.trim() ?? null)
            : actual.observaciones,
        fechaInicio,
        fechaFin,
        cantPersonas: dto.cantPersonas ?? actual.cantPersonas,
        habitaciones,
        comidas,
      });

      await this.guardar(manager, actual);
      return this.findOne(id, manager);
    });
  }

  // ----------------------------------------------------------------- estado

  /**
   * Aprueba una solicitud pendiente. Falla si las fechas ya están ocupadas por
   * otra aprobada o finalizada. Las pendientes que se cruzan y vienen en
   * `rechazarIds` se rechazan; el resto quedan pendientes y bloqueadas.
   */
  async aprobar(
    id: number,
    dto: AprobarReservaDto,
  ): Promise<ResultadoAprobacion> {
    const rechazadas: Reservacione[] = [];
    const resultado = await this.dataSource.transaction(async (manager) => {
      const reserva = await this.cargar(manager, id, false);
      this.asegurarEstado(reserva, ['P'], 'aprobar');
      this.asegurarNoTerminada(reserva);
      await this.asegurarFechasLibres(
        manager,
        reserva.fechaInicio,
        reserva.fechaFin,
        id,
      );

      const pendientes = await this.solapadas(
        manager,
        reserva.fechaInicio,
        reserva.fechaFin,
        ['P'],
        id,
      );
      const rechazarIds = new Set(dto.rechazarIds ?? []);
      for (const rid of rechazarIds) {
        if (!pendientes.some((p) => p.id === rid)) {
          throw new BadRequestException(
            `La reserva ${rid} no es una solicitud pendiente que se cruce con la reserva ${id}`,
          );
        }
      }

      const motivoRechazo =
        dto.motivoRechazo?.trim() ||
        `Las fechas se asignaron a la reserva ${id} (${reserva.nombreIglesia})`;
      for (const pendiente of pendientes.filter((p) => rechazarIds.has(p.id))) {
        pendiente.estado = 'R';
        pendiente.motivoEstado = motivoRechazo;
        await conMotivo(motivoRechazo, () => manager.save(pendiente));
        rechazadas.push(pendiente);
      }

      reserva.estado = 'A';
      reserva.motivoEstado = null;
      await conMotivo('Reserva aprobada', () => this.guardar(manager, reserva));

      return {
        reserva: await this.findOne(id, manager),
        rechazadas: [...rechazarIds],
        pendientesBloqueadas: pendientes
          .filter((p) => !rechazarIds.has(p.id))
          .map(resumen),
      };
    });
    // Los correos salen después de confirmar la transacción, en segundo plano.
    this.notificaciones?.reservaAprobada(resultado.reserva);
    for (const r of rechazadas) this.notificaciones?.reservaRechazada(r);
    return resultado;
  }

  async rechazar(id: number, motivo: string): Promise<Reservacione> {
    const reserva = await this.cambiarEstado(
      id,
      ['P'],
      'R',
      'rechazar',
      motivo.trim(),
    );
    this.notificaciones?.reservaRechazada(reserva);
    return reserva;
  }

  async cancelar(id: number, motivo: string): Promise<Reservacione> {
    const reserva = await this.cambiarEstado(
      id,
      ['P', 'A'],
      'C',
      'cancelar',
      motivo.trim(),
    );
    this.notificaciones?.reservaCancelada(reserva);
    return reserva;
  }

  finalizar(id: number): Promise<Reservacione> {
    return this.cambiarEstado(id, ['A'], 'F', 'finalizar');
  }

  /**
   * Ids de las reservas aprobadas cuya estancia ya terminó. La estancia es el
   * intervalo [fechaInicio, fechaFin), así que termina cuando hoy ≥ fechaFin
   * (el día de salida ya cuenta como terminada). Las eliminadas no se incluyen.
   */
  async aprobadasTerminadas(): Promise<number[]> {
    const reservas = await this.dataSource.getRepository(Reservacione).find({
      select: { id: true },
      where: { estado: 'A', fechaFin: LessThanOrEqual(hoy()) },
      order: { id: 'ASC' },
    });
    return reservas.map((r) => r.id);
  }

  /**
   * Finaliza una reserva aprobada cuya estancia terminó, sin usuario humano:
   * el historial queda sin actor y con el motivo
   * {@link MOTIVO_FINALIZACION_AUTOMATICA}. Devuelve `false` sin cambiar nada
   * si la reserva ya no existe, ya no está aprobada (p. ej. otra instancia o
   * una persona la finalizó antes) o su estancia aún no ha terminado.
   */
  async finalizarAutomaticamente(id: number): Promise<boolean> {
    // Contexto propio: sin actor aunque se llame desde una petición.
    return conContexto({}, () =>
      this.dataSource.transaction(async (manager) => {
        const reserva = await manager.findOne(Reservacione, {
          where: { id },
          ...this.bloqueo(manager),
        });
        if (
          !reserva ||
          reserva.estado !== 'A' ||
          toDia(reserva.fechaFin) > hoy()
        ) {
          return false;
        }
        await this.aplicarEstado(manager, reserva, ['A'], 'F', 'finalizar', {
          motivoHistorial: MOTIVO_FINALIZACION_AUTOMATICA,
        });
        return true;
      }),
    );
  }

  /** Borrado lógico: la reserva y su historial se conservan. */
  async remove(id: number): Promise<{ deleted: boolean }> {
    await this.dataSource.transaction(async (manager) => {
      const reserva = await this.cargar(manager, id, false);
      await manager.softRemove(reserva);
    });
    return { deleted: true };
  }

  // ---------------------------------------------------------------- ayudas

  private async cambiarEstado(
    id: number,
    desde: EstadoReserva[],
    hacia: EstadoReserva,
    accion: string,
    motivo?: string,
  ): Promise<Reservacione> {
    return this.dataSource.transaction(async (manager) => {
      const reserva = await this.cargar(manager, id, false, false, true);
      await this.aplicarEstado(manager, reserva, desde, hacia, accion, {
        motivo,
      });
      return this.findOne(id, manager);
    });
  }

  /**
   * Valida y guarda un cambio de estado. `motivo` se guarda en la reserva y en
   * el historial; `motivoHistorial` solo en el historial (por defecto
   * `motivo` o «Reserva: <acción>»).
   */
  private async aplicarEstado(
    manager: EntityManager,
    reserva: Reservacione,
    desde: EstadoReserva[],
    hacia: EstadoReserva,
    accion: string,
    { motivo, motivoHistorial }: { motivo?: string; motivoHistorial?: string },
  ): Promise<void> {
    this.asegurarEstado(reserva, desde, accion);
    if (hacia === 'C') this.asegurarNoTerminada(reserva);
    if (hacia === 'F' && toDia(reserva.fechaInicio) > hoy()) {
      throw new BadRequestException(
        'No se puede finalizar una reserva cuya estancia aún no ha empezado',
      );
    }
    reserva.estado = hacia;
    reserva.motivoEstado = motivo ?? null;
    await conMotivo(motivoHistorial ?? motivo ?? `Reserva: ${accion}`, () =>
      manager.save(reserva),
    );
  }

  /**
   * En PostgreSQL bloquea la fila hasta el final de la transacción (SELECT …
   * FOR UPDATE): si dos peticiones o instancias cambian el estado a la vez, la
   * segunda espera y ve el estado ya cambiado. SQLite no lo admite, pero ya
   * serializa las escrituras.
   */
  private bloqueo(manager: EntityManager): {
    lock?: { mode: 'pessimistic_write' };
  } {
    return manager.connection.options.type === 'postgres'
      ? { lock: { mode: 'pessimistic_write' } }
      : {};
  }

  private async cargar(
    manager: EntityManager,
    id: number,
    conLineas = true,
    conEliminadas = false,
    bloquear = false,
  ): Promise<Reservacione> {
    const reserva = await manager.findOne(Reservacione, {
      where: { id },
      relations: conLineas ? { habitaciones: true, comidas: true } : {},
      withDeleted: conEliminadas,
      ...(bloquear ? this.bloqueo(manager) : {}),
    });
    if (!reserva) {
      throw new NotFoundException(`No se encontró la reserva con id ${id}`);
    }
    return reserva;
  }

  /** Guarda traduciendo a 409 el choque de fechas que detecta PostgreSQL. */
  private async guardar(
    manager: EntityManager,
    reserva: Reservacione,
  ): Promise<void> {
    try {
      await manager.save(reserva);
    } catch (error) {
      if (esChoqueDeFechas(error)) {
        throw new ConflictException(
          'Las fechas ya están ocupadas por otra reserva aprobada',
        );
      }
      throw error;
    }
  }

  private async solapadas(
    manager: EntityManager,
    fechaInicio: string,
    fechaFin: string,
    estados: EstadoReserva[],
    excluirId?: number,
  ): Promise<Reservacione[]> {
    const inicio = toDia(fechaInicio);
    const fin = toDia(fechaFin);
    const candidatas = await manager.find(Reservacione, {
      where: {
        estado: In(estados),
        fechaInicio: LessThan(fin),
        fechaFin: MoreThan(inicio),
        ...(excluirId !== undefined ? { id: Not(excluirId) } : {}),
      },
      order: { id: 'ASC' },
    });
    return candidatas.filter((r) =>
      seSolapan(inicio, fin, toDia(r.fechaInicio), toDia(r.fechaFin)),
    );
  }

  private async asegurarFechasLibres(
    manager: EntityManager,
    fechaInicio: string,
    fechaFin: string,
    excluirId: number,
  ): Promise<void> {
    const ocupadas = await this.solapadas(
      manager,
      fechaInicio,
      fechaFin,
      ESTADOS_EXCLUSIVOS,
      excluirId,
    );
    if (ocupadas.length > 0) {
      const [primera] = ocupadas;
      throw new ConflictException({
        statusCode: 409,
        error: 'Conflict',
        message: `Las fechas ya están ocupadas por la reserva ${primera.id} (${primera.nombreIglesia}, del ${toDia(primera.fechaInicio)} al ${toDia(primera.fechaFin)}, estado ${primera.estado})`,
        reservasOcupantes: ocupadas.map(resumen),
      });
    }
  }

  /**
   * Aplica `RESERVAS_COINCIDENCIAS` a una solicitud nueva o a un cambio de
   * fechas. Con `permitir` no hace nada; con `bloquear_aprobadas` rechaza si
   * las fechas chocan con una reserva A/F; con `bloquear_todas`, con cualquier
   * P/A/F.
   */
  private async aplicarModoCoincidencias(
    manager: EntityManager,
    fechaInicio: string,
    fechaFin: string,
    excluirId?: number,
    opciones: OpcionesReserva = {},
  ): Promise<void> {
    const modo = this.configuracion.coincidencias;
    if (modo === 'permitir') return;
    const estados =
      modo === 'bloquear_todas' ? ESTADOS_VIGENTES : ESTADOS_EXCLUSIVOS;
    const coincidentes = await this.solapadas(
      manager,
      fechaInicio,
      fechaFin,
      estados,
      excluirId,
    );
    if (coincidentes.length === 0) return;

    const motivo =
      modo === 'bloquear_todas'
        ? 'Las fechas coinciden con otra solicitud o reserva del campamento'
        : 'Las fechas coinciden con una reserva ya aprobada';
    if (opciones.publico) {
      throw new ConflictException({
        statusCode: 409,
        error: 'Conflict',
        message: `${motivo}. Elige otras fechas.`,
        regla: modo,
      });
    }
    throw new ConflictException({
      statusCode: 409,
      error: 'Conflict',
      message: `${motivo} (modo ${modo}): ${coincidentes
        .map(
          (r) =>
            `reserva ${r.id} (${r.nombreIglesia}, ${toDia(r.fechaInicio)} a ${toDia(r.fechaFin)}, estado ${r.estado})`,
        )
        .join('; ')}`,
      regla: modo,
      reservasCoincidentes: coincidentes.map(resumen),
    });
  }

  private asegurarEstado(
    reserva: Reservacione,
    permitidos: EstadoReserva[],
    accion: string,
  ): void {
    if (!permitidos.includes(reserva.estado)) {
      throw new BadRequestException(
        `No se puede ${accion} la reserva ${reserva.id}: está en estado ${reserva.estado} (se requiere ${permitidos.join(' o ')})`,
      );
    }
  }

  private asegurarNoTerminada(reserva: Reservacione): void {
    if (toDia(reserva.fechaFin) < hoy()) {
      throw new BadRequestException(
        `La reserva ${reserva.id} ya terminó (${toDia(reserva.fechaFin)}): sus datos y precios quedan congelados`,
      );
    }
  }

  /** Solo se editan reservas pendientes o aprobadas que no han terminado. */
  private asegurarAbierta(reserva: Reservacione): void {
    if (!ESTADOS_ABIERTOS.includes(reserva.estado)) {
      throw new BadRequestException(
        `La reserva ${reserva.id} está cerrada (estado ${reserva.estado}): sus datos y precios quedan congelados`,
      );
    }
    this.asegurarNoTerminada(reserva);
  }

  private validarTextos(...valores: string[]): void {
    const campos = [
      'nombre de la iglesia',
      'nombre del contacto',
      'teléfono de contacto',
    ];
    valores.forEach((valor, i) => {
      if (!valor?.trim()) {
        throw new BadRequestException(`El ${campos[i]} es obligatorio`);
      }
    });
  }

  /**
   * Límite opcional (`campamento.capacidadMaximaTotal` en config.yaml). Como
   * solo hay una reserva por fecha, equivale a un máximo de personas por reserva.
   */
  private validarCapacidad(cantPersonas: number): void {
    const maximo = this.configuracion.valores.capacidadMaximaTotal;
    if (maximo !== null && cantPersonas > maximo) {
      throw new BadRequestException(
        `El campamento admite como máximo ${maximo} personas (se pidieron ${cantPersonas})`,
      );
    }
  }

  private validarFechas(
    fechaInicio: string,
    fechaFin: string,
    inicioNoPuedeSerPasado: boolean,
  ): void {
    const inicio = toDia(fechaInicio);
    const fin = toDia(fechaFin);
    if (inicio >= fin) {
      throw new BadRequestException(
        'La fecha de fin debe ser posterior a la de inicio',
      );
    }
    if (inicioNoPuedeSerPasado && inicio < hoy()) {
      throw new BadRequestException(
        `No se pueden reservar fechas pasadas (hoy es ${hoy()})`,
      );
    }
  }

  private async lineasHabitacion(
    manager: EntityManager,
    ids: number[],
  ): Promise<ReservaHabitacion[]> {
    if (ids.length === 0) return [];
    const habitaciones = await manager.findBy(Habitacione, { id: In(ids) });
    return ids.map((hid) => {
      const habitacion = habitaciones.find((h) => h.id === hid);
      if (!habitacion) {
        throw new NotFoundException(
          `No se encontró la habitación con id ${hid}`,
        );
      }
      if (!habitacion.activo) {
        throw new BadRequestException(
          `La habitación "${habitacion.nombre}" (id ${hid}) está inactiva y no se puede reservar`,
        );
      }
      return manager.create(ReservaHabitacion, {
        habitacionId: habitacion.id,
        nombre: habitacion.nombre,
        capacidadMax: habitacion.capacidadMax,
        aireAcondicionado: habitacion.aireAcondicionado,
        precioNoche: habitacion.precioActual,
      });
    });
  }

  private async lineasComida(
    manager: EntityManager,
    asignaciones: ComidaAsignadaDto[],
    fechaInicio: string,
    fechaFin: string,
  ): Promise<ReservaComida[]> {
    if (asignaciones.length === 0) return [];
    const ids = [...new Set(asignaciones.map((a) => a.comidaId))];
    const comidas = await manager.findBy(Comida, { id: In(ids) });

    const lineas = asignaciones.map((asignacion) => {
      const comida = comidas.find((c) => c.id === asignacion.comidaId);
      if (!comida) {
        throw new NotFoundException(
          `No se encontró la comida con id ${asignacion.comidaId}`,
        );
      }
      if (!comida.activo) {
        throw new BadRequestException(
          `La comida "${comida.nombre}" (id ${comida.id}) está inactiva y no se puede reservar`,
        );
      }
      if (comida.tipoMenu !== asignacion.tipoMenu) {
        throw new BadRequestException(
          `La comida ${comida.id} es de tipo ${comida.tipoMenu}, no ${asignacion.tipoMenu}`,
        );
      }
      return manager.create(ReservaComida, {
        comidaId: comida.id,
        fecha: toDia(asignacion.fecha),
        tipoMenu: asignacion.tipoMenu,
        ordenDia: asignacion.ordenDia,
        numeroItem: comida.numeroItem,
        nombre: comida.nombre,
        descripcion: comida.descripcion ?? null,
        precioPersona: comida.precioActual,
      });
    });

    this.validarTurnosUnicos(lineas);
    this.validarComidasEnRango(lineas, fechaInicio, fechaFin);
    return lineas;
  }

  private validarTurnosUnicos(lineas: ReservaComida[]): void {
    const vistas = new Set<string>();
    for (const linea of lineas) {
      const clave = claveComida(linea);
      if (vistas.has(clave)) {
        throw new BadRequestException(
          `El turno ${clave.replaceAll('|', ' / ')} está repetido en el plan de comidas`,
        );
      }
      vistas.add(clave);
    }
  }

  /** Las comidas van del día de entrada al de salida, ambos incluidos. */
  private validarComidasEnRango(
    lineas: ReservaComida[],
    fechaInicio: string,
    fechaFin: string,
  ): void {
    const fuera = lineas.find(
      (l) =>
        toDia(l.fecha) < toDia(fechaInicio) || toDia(l.fecha) > toDia(fechaFin),
    );
    if (fuera) {
      throw new BadRequestException(
        `La comida del ${toDia(fuera.fecha)} queda fuera de la estancia (${toDia(fechaInicio)} a ${toDia(fechaFin)}): ajusta comidasAsignadas`,
      );
    }
  }

  /** Añade noches, subtotales y total calculados con los precios guardados. */
  private conCostos(reserva: Reservacione): Reservacione {
    const n = noches(reserva.fechaInicio, reserva.fechaFin);
    const habitaciones = [...(reserva.habitaciones ?? [])].sort(
      (a, b) => a.habitacionId - b.habitacionId,
    );
    const comidas = [...(reserva.comidas ?? [])].sort((a, b) =>
      claveComida(a).localeCompare(claveComida(b)),
    );

    for (const linea of habitaciones) {
      linea.noches = n;
      linea.subtotal = multiplicar(linea.precioNoche, n);
    }
    for (const linea of comidas) {
      linea.personas = reserva.cantPersonas;
      linea.subtotal = multiplicar(linea.precioPersona, reserva.cantPersonas);
    }

    const totalHabitaciones = sumar(habitaciones.map((l) => l.subtotal!));
    const totalComidas = sumar(comidas.map((l) => l.subtotal!));
    reserva.habitaciones = habitaciones;
    reserva.comidas = comidas;
    reserva.costos = {
      noches: n,
      habitaciones: totalHabitaciones,
      comidas: totalComidas,
      total: sumar([totalHabitaciones, totalComidas]),
    };
    return reserva;
  }
}
