import {
  ConflictException,
  Injectable,
  Logger,
  OnApplicationBootstrap,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import { User } from '../auth/entities/user.entity';
import { PASSWORD_MAX, PASSWORD_MIN } from '../auth/password';
import { ComidasService } from '../comidas/comidas.service';
import { Comida } from '../comidas/entities/comida.entity';
import { conHoy, hoy, noches, sumarDias } from '../common/fechas';
import { ConfiguracionCampamentoService } from '../config/configuracion-campamento.service';
import { parseBoolean } from '../config/runtime-options';
import { Habitacione } from '../habitaciones/entities/habitacione.entity';
import { HabitacionesService } from '../habitaciones/habitaciones.service';
import { conContexto } from '../historial/contexto';
import { ComidaAsignadaDto } from '../reservaciones/dto/create-reservacione.dto';
import {
  EstadoReserva,
  Reservacione,
} from '../reservaciones/entities/reservacione.entity';
import { ReservacionesService } from '../reservaciones/reservaciones.service';
import { UsuariosService } from '../usuarios/usuarios.service';
import {
  CAMBIO_PRECIO_DEMO,
  COMIDAS_DEMO,
  HABITACIONES_DEMO,
  RESERVAS_DEMO,
  ReservaDemo,
  USUARIOS_DEMO,
} from './datos-demo';

export interface ResumenDatosDemo {
  habitaciones: number;
  comidas: number;
  usuarios: number;
  reservaciones: Record<EstadoReserva, number>;
  /** Reservas que la configuración de coincidencias no dejó crear. */
  omitidas: string[];
}

const MOTIVO_CARGA = 'Carga de datos de demostración';

/** Turno de cada tipo de comida dentro del día. */
const ORDEN_DIA = { D: 1, M: 2, C: 3 } as const;

/**
 * Datos de demostración (habitaciones, menú, usuarios y reservas en todos los
 * estados) para probar la API en un entorno vacío. Todo pasa por los servicios
 * de la app, así que respeta sus validaciones y deja historial.
 *
 * Solo carga si no hay habitaciones, comidas ni reservas (ni siquiera
 * eliminadas): si ya hay datos no hace nada. Al arrancar se ejecuta solo con
 * `DATOS_DEMO=true`; también se puede lanzar con `pnpm datos:demo`. Las fechas
 * se calculan respecto a hoy en la zona horaria del servidor (`TZ`).
 * `DATOS_DEMO_PASSWORD` solo hace falta para los usuarios de ejemplo.
 */
@Injectable()
export class DatosDemoService implements OnApplicationBootstrap {
  private readonly logger = new Logger(DatosDemoService.name);

  constructor(
    @InjectDataSource() private readonly dataSource: DataSource,
    private readonly habitaciones: HabitacionesService,
    private readonly comidas: ComidasService,
    private readonly reservaciones: ReservacionesService,
    private readonly usuarios: UsuariosService,
    private readonly configuracion: ConfiguracionCampamentoService,
    private readonly configService: ConfigService,
  ) {}

  async onApplicationBootstrap(): Promise<void> {
    const activo = parseBoolean(
      'DATOS_DEMO',
      this.configService.get<string>('DATOS_DEMO'),
      false,
    );
    if (!activo) return;
    try {
      await this.cargar();
    } catch (error) {
      // No impide arrancar: la API sigue sirviendo con lo que se haya cargado.
      this.logger.error(
        `No se pudieron cargar los datos de demostración: ${(error as Error).message}`,
        (error as Error).stack,
      );
    }
  }

  /** Carga los datos si la base está vacía. Devuelve null si no hizo nada. */
  async cargar(): Promise<ResumenDatosDemo | null> {
    const existentes = await this.datosExistentes();
    if (existentes) {
      this.logger.log(
        `Datos de demostración no cargados: la base ya tiene datos (${existentes}).`,
      );
      return null;
    }

    this.logger.log(`Cargando datos de demostración (hoy es ${hoy()})...`);
    const resumen = await conContexto({ motivo: MOTIVO_CARGA }, () =>
      this.cargarTodo(),
    );
    const estados = Object.entries(resumen.reservaciones)
      .map(([estado, total]) => `${estado}=${total}`)
      .join(', ');
    this.logger.log(
      `Datos de demostración cargados: ${resumen.habitaciones} habitaciones, ${resumen.comidas} comidas, ` +
        `${resumen.usuarios} usuarios y reservas ${estados}.`,
    );
    return resumen;
  }

  private async datosExistentes(): Promise<string | null> {
    const opciones = { withDeleted: true };
    const [habitaciones, comidas, reservaciones] = await Promise.all([
      this.dataSource.getRepository(Habitacione).count(opciones),
      this.dataSource.getRepository(Comida).count(opciones),
      this.dataSource.getRepository(Reservacione).count(opciones),
    ]);
    if (habitaciones + comidas + reservaciones === 0) return null;
    return `${habitaciones} habitaciones, ${comidas} comidas y ${reservaciones} reservas`;
  }

  private async cargarTodo(): Promise<ResumenDatosDemo> {
    const habitaciones = new Map<string, Habitacione>();
    for (const datos of HABITACIONES_DEMO) {
      habitaciones.set(datos.nombre, await this.habitaciones.create(datos));
    }

    const comidas: Comida[] = [];
    for (const datos of COMIDAS_DEMO) {
      comidas.push(await this.comidas.create(datos));
    }

    const usuarios = await this.crearUsuarios();

    // Primero se crean todas como pendientes y después se cambian los
    // estados, igual que en la vida real: así las pendientes que se cruzan con
    // una aprobada existen antes de aprobarla.
    const hoyReal = hoy();
    const ids = new Map<string, number>();
    const omitidas: string[] = [];
    for (const [indice, datos] of RESERVAS_DEMO.entries()) {
      const id = await this.crearReserva(
        datos,
        indice,
        hoyReal,
        habitaciones,
        comidas,
      );
      if (id === null) omitidas.push(datos.nombreIglesia);
      else ids.set(datos.clave, id);
    }

    await this.cambiarEstados(ids, hoyReal);
    await this.cambiarPrecio(habitaciones);

    const reservaciones: Record<EstadoReserva, number> = {
      P: 0,
      A: 0,
      R: 0,
      C: 0,
      F: 0,
    };
    for (const reserva of await this.reservaciones.findAll()) {
      reservaciones[reserva.estado]++;
    }

    return {
      habitaciones: habitaciones.size,
      comidas: comidas.length,
      usuarios,
      reservaciones,
      omitidas,
    };
  }

  private async crearUsuarios(): Promise<number> {
    const password = this.configService.get<string>('DATOS_DEMO_PASSWORD');
    if (!password) {
      this.logger.warn(
        'DATOS_DEMO_PASSWORD no está definida: no se crean los usuarios de demostración.',
      );
      return 0;
    }
    if (password.length < PASSWORD_MIN || password.length > PASSWORD_MAX) {
      this.logger.warn(
        `DATOS_DEMO_PASSWORD debe tener entre ${PASSWORD_MIN} y ${PASSWORD_MAX} caracteres: no se crean los usuarios de demostración.`,
      );
      return 0;
    }

    let creados = 0;
    const repositorio = this.dataSource.getRepository(User);
    for (const usuario of USUARIOS_DEMO) {
      const existe = await repositorio.exists({
        where: { email: usuario.email },
        withDeleted: true,
      });
      if (existe) {
        this.logger.log(
          `El usuario ${usuario.email} ya existe: se deja igual.`,
        );
        continue;
      }
      await this.usuarios.create({ ...usuario, password });
      this.logger.log(
        `Usuario de demostración creado: ${usuario.email} (${usuario.rol}).`,
      );
      creados++;
    }
    return creados;
  }

  /**
   * Crea la reserva como pendiente. Las que empiezan en el pasado se crean
   * «el día de entrada», para que pasen las mismas validaciones que tuvieron
   * en su momento. Devuelve null si el modo de coincidencias no la admite.
   */
  private async crearReserva(
    datos: ReservaDemo,
    indice: number,
    hoyReal: string,
    habitaciones: Map<string, Habitacione>,
    comidas: Comida[],
  ): Promise<number | null> {
    const fechaInicio = sumarDias(hoyReal, datos.inicio);
    const fechaFin = sumarDias(hoyReal, datos.fin);
    const maximo = this.configuracion.valores.capacidadMaximaTotal;
    const dto = {
      nombreIglesia: datos.nombreIglesia,
      nombreContacto: datos.nombreContacto,
      telefonoContacto: datos.telefonoContacto,
      emailContacto: datos.emailContacto,
      fechaInicio,
      fechaFin,
      cantPersonas:
        maximo !== null
          ? Math.min(datos.cantPersonas, maximo)
          : datos.cantPersonas,
      observaciones: datos.observaciones,
      habitacionesIds: datos.habitaciones.map((nombre) => {
        const habitacion = habitaciones.get(nombre);
        if (!habitacion) throw new Error(`Habitación desconocida: ${nombre}`);
        return habitacion.id;
      }),
      comidasAsignadas: planDeComidas(fechaInicio, fechaFin, comidas, indice),
    };

    try {
      const reserva = await this.enFecha(fechaInicio, hoyReal, () =>
        this.reservaciones.create(dto),
      );
      return reserva.id;
    } catch (error) {
      if (error instanceof ConflictException) {
        this.logger.warn(
          `Reserva de demostración omitida (${datos.nombreIglesia}): ${error.message}`,
        );
        return null;
      }
      throw error;
    }
  }

  private async cambiarEstados(
    ids: Map<string, number>,
    hoyReal: string,
  ): Promise<void> {
    const conId = RESERVAS_DEMO.filter((datos) => ids.has(datos.clave));

    // Aprobaciones (y finalizaciones) primero: rechazan las que se cruzan.
    // Las pasadas quedan ya finalizadas (F) aquí mismo, sin depender de
    // ninguna finalización automática.
    for (const datos of conId) {
      if (!['A', 'F'].includes(datos.estado) && !datos.aprobadaAntes) continue;
      const id = ids.get(datos.clave)!;
      const rechazadas = conId.filter(
        (otra) => otra.rechazadaAlAprobar === datos.clave,
      );
      const fechaInicio = sumarDias(hoyReal, datos.inicio);
      await this.enFecha(fechaInicio, hoyReal, () =>
        this.reservaciones.aprobar(id, {
          rechazarIds: rechazadas.map((otra) => ids.get(otra.clave)!),
          motivoRechazo: rechazadas[0]?.motivo,
        }),
      );
      if (datos.estado === 'F') {
        await this.reservaciones.finalizar(id);
      }
    }

    // Rechazos y cancelaciones. Las pasadas se deciden «el día de entrada»:
    // una reserva que ya terminó no se puede cancelar.
    for (const datos of conId) {
      const id = ids.get(datos.clave)!;
      const fechaInicio = sumarDias(hoyReal, datos.inicio);
      if (datos.estado === 'R' && !datos.rechazadaAlAprobar) {
        await this.enFecha(fechaInicio, hoyReal, () =>
          this.reservaciones.rechazar(id, datos.motivo!),
        );
      } else if (datos.estado === 'C') {
        await this.enFecha(fechaInicio, hoyReal, () =>
          this.reservaciones.cancelar(id, datos.motivo!),
        );
      }
    }
  }

  /**
   * Sube el precio de una habitación: las reservas pendientes que la usan
   * toman el precio nuevo y las aprobadas mantienen el que se les dio.
   */
  private async cambiarPrecio(
    habitaciones: Map<string, Habitacione>,
  ): Promise<void> {
    const habitacion = habitaciones.get(CAMBIO_PRECIO_DEMO.habitacion)!;
    const afectadas = await this.habitaciones.reservasAfectadas(
      habitacion.id,
      CAMBIO_PRECIO_DEMO.precioNuevo,
    );
    await this.habitaciones.update(habitacion.id, {
      precioActual: CAMBIO_PRECIO_DEMO.precioNuevo,
      decisionesPrecio: afectadas.map((afectada) => ({
        reservacionId: afectada.reservacionId,
        precio: afectada.estado === 'P' ? 'nuevo' : 'anterior',
      })),
    });
  }

  /** Ejecuta `fn` el día `fecha` si es pasado; si no, hoy. */
  private enFecha<T>(
    fecha: string,
    hoyReal: string,
    fn: () => Promise<T>,
  ): Promise<T> {
    return fecha < hoyReal ? conHoy(fecha, fn) : fn();
  }
}

/**
 * Plan de comidas de una estancia: el día de llegada almuerzo y cena, los
 * días intermedios las tres comidas y el día de salida solo el desayuno. Los
 * platos van rotando para que cada reserva tenga un menú variado.
 */
export function planDeComidas(
  fechaInicio: string,
  fechaFin: string,
  comidas: Comida[],
  desplazamiento = 0,
): ComidaAsignadaDto[] {
  const porTipo = {
    D: comidas.filter((comida) => comida.tipoMenu === 'D'),
    M: comidas.filter((comida) => comida.tipoMenu === 'M'),
    C: comidas.filter((comida) => comida.tipoMenu === 'C'),
  };
  const totalDias = noches(fechaInicio, fechaFin);
  const plan: ComidaAsignadaDto[] = [];

  for (let dia = 0; dia <= totalDias; dia++) {
    const tipos: Array<'D' | 'M' | 'C'> =
      dia === 0 ? ['M', 'C'] : dia === totalDias ? ['D'] : ['D', 'M', 'C'];
    for (const tipoMenu of tipos) {
      const opciones = porTipo[tipoMenu];
      if (opciones.length === 0) continue;
      const comida = opciones[(dia + desplazamiento) % opciones.length];
      plan.push({
        fecha: sumarDias(fechaInicio, dia),
        tipoMenu,
        ordenDia: ORDEN_DIA[tipoMenu],
        comidaId: comida.id,
      });
    }
  }
  return plan;
}
