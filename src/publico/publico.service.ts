import {
  BadRequestException,
  ForbiddenException,
  Inject,
  Injectable,
  Logger,
  Optional,
} from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { randomInt } from 'node:crypto';
import { DataSource, In, LessThan, MoreThan, Not } from 'typeorm';
import { codigoSolicitud } from '../common/codigo-solicitud';
import { noches, toDia } from '../common/fechas';
import { Comida } from '../comidas/entities/comida.entity';
import {
  MAX_DIAS_CONSULTA,
  ModoCoincidencias,
} from '../config/configuracion-campamento';
import { ConfiguracionCampamentoService } from '../config/configuracion-campamento.service';
import { NotificacionesService } from '../correo/notificaciones.service';
import { Habitacione } from '../habitaciones/entities/habitacione.entity';
import { conContexto, contextoActual } from '../historial/contexto';
import {
  CostosReserva,
  Reservacione,
} from '../reservaciones/entities/reservacione.entity';
import {
  ESTADOS_EXCLUSIVOS,
  ReservacionesService,
} from '../reservaciones/reservaciones.service';
import {
  VERIFICADOR_CAPTCHA,
  type VerificadorCaptcha,
} from './captcha/verificador-captcha';
import { SolicitudPublicaDto } from './dto/solicitud-publica.dto';

export const MOTIVO_SOLICITUD_PUBLICA = 'Solicitud pública';

const DIA_MS = 86_400_000;

/** Explicación de cada modo, para que el frontend la muestre tal cual. */
export const DESCRIPCION_REGLAS: Record<ModoCoincidencias, string> = {
  permitir:
    'Se aceptan solicitudes aunque coincidan con otras; el campamento decide cuál aprueba. Solo los días ocupados por una reserva aprobada no están disponibles.',
  bloquear_aprobadas:
    'No se aceptan solicitudes en días ocupados por una reserva aprobada.',
  bloquear_todas:
    'No se aceptan solicitudes en días ocupados por una reserva aprobada ni en días con otra solicitud pendiente.',
};

export interface RespuestaDisponibilidad {
  fechaInicio: string;
  fechaFin: string;
  disponible: boolean;
  /** Días cubiertos por una reserva aprobada o finalizada. */
  diasOcupados: string[];
  /** Solo con `bloquear_todas`: días con solicitudes pendientes. */
  diasConSolicitudes?: string[];
  regla: ModoCoincidencias;
  descripcionRegla: string;
}

export interface RespuestaCalendario {
  mes: string;
  diasOcupados: string[];
  diasConSolicitudes?: string[];
  regla: ModoCoincidencias;
  descripcionRegla: string;
}

export interface RespuestaSolicitudPublica {
  codigo: string;
  fechaInicio: string;
  fechaFin: string;
  cantPersonas: number;
  estado: 'pendiente';
  mensaje: string;
  costosEstimados?: CostosReserva;
  disponibilidad?: { fechasLibres: boolean; aviso: string };
}

export { codigoSolicitud };

/** Suma días a 'YYYY-MM-DD' (en UTC, sin efectos de horario de verano). */
function sumarDias(dia: string, n: number): string {
  return new Date(Date.parse(`${dia}T00:00:00Z`) + n * DIA_MS)
    .toISOString()
    .slice(0, 10);
}

function esDiaValido(dia: string): boolean {
  const ms = Date.parse(`${dia}T00:00:00Z`);
  return !Number.isNaN(ms) && new Date(ms).toISOString().slice(0, 10) === dia;
}

/**
 * Lo que puede ver y hacer el público, sin sesión. Nunca devuelve nombres de
 * iglesias, contactos ni ids de otras reservas: solo días.
 */
@Injectable()
export class PublicoService {
  private readonly logger = new Logger('Publico');

  constructor(
    @InjectDataSource() private readonly dataSource: DataSource,
    private readonly reservaciones: ReservacionesService,
    private readonly configuracion: ConfiguracionCampamentoService,
    @Inject(VERIFICADOR_CAPTCHA) private readonly captcha: VerificadorCaptcha,
    // Opcional: sin él (p. ej. en tests) no se envían correos.
    @Optional() private readonly notificaciones?: NotificacionesService,
  ) {}

  configuracionPublica() {
    const c = this.configuracion.valores;
    return {
      campamento: {
        nombre: c.nombre,
        direccion: c.direccion,
        telefono: c.telefono,
        email: c.email,
      },
      personasMinimas: c.personasMinimas,
      capacidadMaximaTotal: c.capacidadMaximaTotal,
      solicitudPublicaHabilitada: c.solicitudPublicaHabilitada,
      disponibilidadPublica: c.disponibilidadPublica,
      preciosPublicos: c.preciosPublicos,
      coincidencias: {
        modo: c.coincidencias,
        descripcion: DESCRIPCION_REGLAS[c.coincidencias],
      },
      captcha: {
        activo: this.captcha.activo,
        proveedor: this.captcha.proveedor,
        // Solo la clave pública del widget; el secreto nunca sale de aquí.
        clavePublica: this.captcha.clavePublica,
      },
      maxDiasConsulta: MAX_DIAS_CONSULTA,
    };
  }

  async disponibilidad(
    fechaInicio: string,
    fechaFin: string,
  ): Promise<RespuestaDisponibilidad> {
    this.asegurarDisponibilidadPublica();
    const inicio = toDia(fechaInicio);
    const fin = toDia(fechaFin);
    if (!esDiaValido(inicio) || !esDiaValido(fin)) {
      throw new BadRequestException('Las fechas no son válidas (YYYY-MM-DD)');
    }
    if (inicio >= fin) {
      throw new BadRequestException(
        'La fecha de fin debe ser posterior a la de inicio',
      );
    }
    const dias = (Date.parse(fin) - Date.parse(inicio)) / DIA_MS;
    if (dias > MAX_DIAS_CONSULTA) {
      throw new BadRequestException(
        `El rango consultado no puede superar ${MAX_DIAS_CONSULTA} días`,
      );
    }

    const { diasOcupados, diasConSolicitudes, regla } = await this.diasEntre(
      inicio,
      fin,
    );
    const disponible =
      diasOcupados.length === 0 &&
      (regla !== 'bloquear_todas' || diasConSolicitudes.length === 0);
    return {
      fechaInicio: inicio,
      fechaFin: fin,
      disponible,
      diasOcupados,
      ...(regla === 'bloquear_todas' ? { diasConSolicitudes } : {}),
      regla,
      descripcionRegla: DESCRIPCION_REGLAS[regla],
    };
  }

  async calendario(mes: string): Promise<RespuestaCalendario> {
    this.asegurarDisponibilidadPublica();
    const inicio = `${mes}-01`;
    if (!esDiaValido(inicio)) {
      throw new BadRequestException('mes debe tener el formato YYYY-MM');
    }
    const [anio, m] = mes.split('-').map(Number);
    const fin = new Date(Date.UTC(anio, m, 1)).toISOString().slice(0, 10);
    const { diasOcupados, diasConSolicitudes, regla } = await this.diasEntre(
      inicio,
      fin,
    );
    return {
      mes,
      diasOcupados,
      ...(regla === 'bloquear_todas' ? { diasConSolicitudes } : {}),
      regla,
      descripcionRegla: DESCRIPCION_REGLAS[regla],
    };
  }

  /** Habitaciones y comidas activas, solo con lo necesario para elegir. */
  async catalogo() {
    const conPrecios = this.configuracion.valores.preciosPublicos;
    const [habitaciones, comidas] = await Promise.all([
      this.dataSource.getRepository(Habitacione).find({
        where: { activo: true },
        order: { id: 'ASC' },
      }),
      this.dataSource.getRepository(Comida).find({
        where: { activo: true },
        order: { tipoMenu: 'ASC', numeroItem: 'ASC' },
      }),
    ]);
    return {
      preciosPublicos: conPrecios,
      habitaciones: habitaciones.map((h) => ({
        id: h.id,
        nombre: h.nombre,
        descripcion: h.descripcion ?? null,
        capacidadMax: h.capacidadMax,
        aireAcondicionado: h.aireAcondicionado,
        ...(conPrecios ? { precioNoche: h.precioActual } : {}),
      })),
      comidas: comidas.map((c) => ({
        id: c.id,
        tipoMenu: c.tipoMenu,
        numeroItem: c.numeroItem,
        nombre: c.nombre,
        descripcion: c.descripcion ?? null,
        ...(conPrecios ? { precioPersona: c.precioActual } : {}),
      })),
    };
  }

  async solicitar(
    dto: SolicitudPublicaDto,
    ip?: string,
  ): Promise<RespuestaSolicitudPublica> {
    const c = this.configuracion.valores;
    if (!c.solicitudPublicaHabilitada) {
      throw new ForbiddenException(
        'Las solicitudes de reserva en línea no están habilitadas. Contacta directamente con el campamento.',
      );
    }

    const { sitioWeb, captchaToken, ...datos } = dto;

    // Campo trampa: un humano no lo ve; un bot suele rellenarlo. Se responde
    // como un éxito para no darle pistas, pero no se guarda nada.
    if (sitioWeb?.trim()) {
      this.logger.warn(
        `Solicitud pública descartada por el campo trampa (ip ${ip ?? 'desconocida'}, fechas ${toDia(dto.fechaInicio)} a ${toDia(dto.fechaFin)})`,
      );
      return this.respuestaFicticia(dto);
    }

    if (!(await this.captcha.verificar(captchaToken, ip))) {
      throw new BadRequestException(
        'No se pudo verificar el CAPTCHA. Vuelve a intentarlo.',
      );
    }

    // Sin usuario: el historial guarda el motivo y la IP como auditoría.
    const reserva = await conContexto(
      { ...contextoActual(), motivo: MOTIVO_SOLICITUD_PUBLICA, ip },
      () => this.reservaciones.create(datos, { publico: true }),
    );
    this.logger.log(
      `Solicitud pública ${codigoSolicitud(reserva.id)} recibida (ip ${ip ?? 'desconocida'})`,
    );
    this.notificaciones?.solicitudPublicaRecibida(reserva);

    return {
      codigo: codigoSolicitud(reserva.id),
      fechaInicio: toDia(reserva.fechaInicio),
      fechaFin: toDia(reserva.fechaFin),
      cantPersonas: reserva.cantPersonas,
      estado: 'pendiente',
      mensaje:
        'Solicitud recibida. El campamento la revisará y se pondrá en contacto contigo.',
      ...(c.preciosPublicos ? { costosEstimados: reserva.costos } : {}),
      ...(c.disponibilidadPublica
        ? {
            disponibilidad: await this.avisoDisponibilidad(
              toDia(reserva.fechaInicio),
              toDia(reserva.fechaFin),
              reserva.id,
            ),
          }
        : {}),
    };
  }

  // ---------------------------------------------------------------- ayudas

  private asegurarDisponibilidadPublica(): void {
    if (!this.configuracion.valores.disponibilidadPublica) {
      throw new ForbiddenException(
        'La consulta pública de disponibilidad está desactivada. Contacta con el campamento para conocer las fechas libres.',
      );
    }
  }

  /** Días de [inicio, fin) cubiertos por reservas A/F y por solicitudes P. */
  private async diasEntre(inicio: string, fin: string) {
    const reservas = await this.dataSource.getRepository(Reservacione).find({
      select: { fechaInicio: true, fechaFin: true, estado: true },
      where: {
        estado: In([...ESTADOS_EXCLUSIVOS, 'P']),
        fechaInicio: LessThan(fin),
        fechaFin: MoreThan(inicio),
      },
    });
    const ocupados = new Set<string>();
    const pendientes = new Set<string>();
    for (const r of reservas) {
      const destino = ESTADOS_EXCLUSIVOS.includes(r.estado)
        ? ocupados
        : pendientes;
      const desde =
        toDia(r.fechaInicio) > inicio ? toDia(r.fechaInicio) : inicio;
      const hasta = toDia(r.fechaFin) < fin ? toDia(r.fechaFin) : fin;
      for (let d = desde; d < hasta; d = sumarDias(d, 1)) destino.add(d);
    }
    // Un día ocupado por una aprobada ya no se muestra como "con solicitudes".
    for (const d of ocupados) pendientes.delete(d);
    return {
      diasOcupados: [...ocupados].sort(),
      diasConSolicitudes: [...pendientes].sort(),
      regla: this.configuracion.coincidencias,
    };
  }

  private async avisoDisponibilidad(
    inicio: string,
    fin: string,
    propiaId: number,
  ) {
    const otras = await this.dataSource.getRepository(Reservacione).count({
      where: {
        estado: In([...ESTADOS_EXCLUSIVOS, 'P']),
        fechaInicio: LessThan(fin),
        fechaFin: MoreThan(inicio),
        id: Not(propiaId),
      },
    });
    return otras === 0
      ? { fechasLibres: true, aviso: 'Las fechas están libres.' }
      : {
          fechasLibres: false,
          aviso:
            'Hay otras solicitudes o reservas para esas fechas; la aprobación depende del campamento.',
        };
  }

  /** Respuesta indistinguible de un éxito, para el campo trampa. */
  private respuestaFicticia(
    dto: SolicitudPublicaDto,
  ): RespuestaSolicitudPublica {
    const c = this.configuracion.valores;
    return {
      codigo: codigoSolicitud(randomInt(1, 1_000_000)),
      fechaInicio: toDia(dto.fechaInicio),
      fechaFin: toDia(dto.fechaFin),
      cantPersonas: dto.cantPersonas,
      estado: 'pendiente',
      mensaje:
        'Solicitud recibida. El campamento la revisará y se pondrá en contacto contigo.',
      ...(c.preciosPublicos
        ? {
            costosEstimados: {
              noches: noches(dto.fechaInicio, dto.fechaFin),
              habitaciones: 0,
              comidas: 0,
              total: 0,
            },
          }
        : {}),
      ...(c.disponibilidadPublica
        ? {
            disponibilidad: {
              fechasLibres: true,
              aviso: 'Las fechas están libres.',
            },
          }
        : {}),
    };
  }
}
