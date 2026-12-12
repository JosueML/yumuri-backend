import type { Rol } from '../auth/roles';
import type { EstadoReserva } from '../reservaciones/entities/reservacione.entity';

/**
 * Contenido de los datos de demostración. Las fechas de las reservas son
 * desplazamientos en días respecto a «hoy», para que el conjunto tenga sentido
 * el día que se cargue.
 */

export interface HabitacionDemo {
  nombre: string;
  capacidadMax: number;
  aireAcondicionado: boolean;
  precioActual: number;
  descripcion: string;
}

export const HABITACIONES_DEMO: HabitacionDemo[] = [
  {
    nombre: 'Cabaña Los Mangos',
    capacidadMax: 12,
    aireAcondicionado: true,
    precioActual: 35,
    descripcion: 'Cabaña con literas, baño propio y portal frente al mangal',
  },
  {
    nombre: 'Cabaña Las Palmas',
    capacidadMax: 12,
    aireAcondicionado: true,
    precioActual: 35,
    descripcion: 'Cabaña con literas y baño propio, junto a la cancha',
  },
  {
    nombre: 'Cabaña El Yumurí',
    capacidadMax: 16,
    aireAcondicionado: false,
    precioActual: 25,
    descripcion: 'Cabaña con ventiladores y vista al valle del Yumurí',
  },
  {
    nombre: 'Albergue de Varones',
    capacidadMax: 40,
    aireAcondicionado: false,
    precioActual: 60,
    descripcion: 'Nave con literas, ventiladores de techo y baños colectivos',
  },
  {
    nombre: 'Albergue de Hembras',
    capacidadMax: 40,
    aireAcondicionado: false,
    precioActual: 60,
    descripcion: 'Nave con literas, ventiladores de techo y baños colectivos',
  },
  {
    nombre: 'Dormitorio El Valle',
    capacidadMax: 24,
    aireAcondicionado: false,
    precioActual: 30,
    descripcion: 'Dormitorio corrido con ventiladores, cerca del comedor',
  },
  {
    nombre: 'Habitación Ceiba',
    capacidadMax: 4,
    aireAcondicionado: true,
    precioActual: 28,
    descripcion: 'Habitación familiar con cama matrimonial y dos literas',
  },
  {
    nombre: 'Habitación Pastoral',
    capacidadMax: 2,
    aireAcondicionado: true,
    precioActual: 20,
    descripcion: 'Para pastores o líderes: dos camas, baño propio y mesa',
  },
];

export interface ComidaDemo {
  tipoMenu: 'D' | 'M' | 'C';
  nombre: string;
  descripcion: string;
  precioActual: number;
}

/** D = desayuno, M = almuerzo, C = cena. */
export const COMIDAS_DEMO: ComidaDemo[] = [
  {
    tipoMenu: 'D',
    nombre: 'Pan con tortilla y café con leche',
    descripcion: 'Pan de flauta con tortilla de huevo, café con leche',
    precioActual: 2.5,
  },
  {
    tipoMenu: 'D',
    nombre: 'Pan con mantequilla, frutas y jugo',
    descripcion: 'Frutas de estación (guayaba, fruta bomba) y jugo natural',
    precioActual: 2.25,
  },
  {
    tipoMenu: 'D',
    nombre: 'Revoltillo con batido',
    descripcion: 'Revoltillo, pan tostado y batido de fruta bomba',
    precioActual: 3,
  },
  {
    tipoMenu: 'M',
    nombre: 'Congrí con cerdo asado',
    descripcion: 'Arroz congrí, cerdo asado, yuca con mojo y ensalada',
    precioActual: 6.5,
  },
  {
    tipoMenu: 'M',
    nombre: 'Arroz con frijoles negros y pollo en salsa',
    descripcion: 'Arroz blanco, potaje de frijoles negros y pollo en salsa',
    precioActual: 6,
  },
  {
    tipoMenu: 'M',
    nombre: 'Arroz con pollo a la chorrera',
    descripcion: 'Arroz amarillo con pollo y plátano maduro frito',
    precioActual: 5.75,
  },
  {
    tipoMenu: 'M',
    nombre: 'Picadillo a la habanera',
    descripcion: 'Picadillo, arroz blanco, boniato frito y ensalada de col',
    precioActual: 5.5,
  },
  {
    tipoMenu: 'C',
    nombre: 'Arroz moro con pollo frito',
    descripcion: 'Arroz moro, pollo frito, tostones y ensalada de tomate',
    precioActual: 6,
  },
  {
    tipoMenu: 'C',
    nombre: 'Espaguetis con queso',
    descripcion: 'Espaguetis con salsa de tomate y queso, ensalada de estación',
    precioActual: 4.75,
  },
  {
    tipoMenu: 'C',
    nombre: 'Ajiaco criollo',
    descripcion: 'Ajiaco con carne, viandas y casabe',
    precioActual: 5.25,
  },
];

export interface UsuarioDemo {
  email: string;
  nombre: string;
  rol: Rol;
}

/** Uno por cada rol distinto de admin (el admin inicial sale de ADMIN_EMAIL). */
export const USUARIOS_DEMO: UsuarioDemo[] = [
  {
    email: 'recepcion@campamento.local',
    nombre: 'Yanet Recepción',
    rol: 'staff',
  },
  {
    email: 'consulta@campamento.local',
    nombre: 'Osmany Consulta',
    rol: 'viewer',
  },
];

export interface ReservaDemo {
  clave: string;
  nombreIglesia: string;
  nombreContacto: string;
  telefonoContacto: string;
  emailContacto?: string;
  /** Días respecto a hoy (negativo = pasado). */
  inicio: number;
  fin: number;
  cantPersonas: number;
  /** Nombres de HABITACIONES_DEMO. */
  habitaciones: string[];
  observaciones?: string;
  /** Estado final. */
  estado: EstadoReserva;
  /** Rechazo o cancelación. */
  motivo?: string;
  /** Cancelada después de haber sido aprobada. */
  aprobadaAntes?: boolean;
  /** Rechazada al aprobar la reserva con esta clave (por cruce de fechas). */
  rechazadaAlAprobar?: string;
}

/**
 * Reservas en todos los estados, repartidas unos seis meses antes y después de
 * hoy. En el calendario:
 * - en el pasado: cinco finalizadas, una rechazada y una cancelada después de
 *   aprobarse (la decisión se tomó antes de su entrada);
 * - una aprobada en curso (empezó ayer y termina pasado mañana);
 * - aprobadas futuras; con `ebenezer` se cruzan dos pendientes que también se
 *   cruzan entre sí (`fuente-vida` e `iglesia-dios`);
 * - una pendiente rechazada al aprobar `pinos-nuevos`, otra rechazada a mano,
 *   dos canceladas (una pendiente y una aprobada) y pendientes sin conflicto.
 *
 * Nunca hay dos aprobadas o finalizadas que compartan noche.
 */
export const RESERVAS_DEMO: ReservaDemo[] = [
  {
    clave: 'bolondron',
    nombreIglesia: 'Iglesia Bautista Monte Sinaí de Bolondrón',
    nombreContacto: 'Pastor Yusniel Torres',
    telefonoContacto: '+53 5218 3364',
    emailContacto: 'montesinai.bolondron@example.com',
    inicio: -170,
    fin: -166,
    cantPersonas: 115,
    habitaciones: [
      'Albergue de Varones',
      'Albergue de Hembras',
      'Cabaña Los Mangos',
      'Habitación Pastoral',
    ],
    observaciones: 'Retiro de líderes de la asociación',
    estado: 'F',
  },
  {
    clave: 'pentecostal-limonar',
    nombreIglesia: 'Iglesia Pentecostal Monte de Sion de Limonar',
    nombreContacto: 'Hermano Yordanis Pérez',
    telefonoContacto: '+53 5390 1172',
    inicio: -140,
    fin: -137,
    cantPersonas: 80,
    habitaciones: ['Dormitorio El Valle', 'Cabaña El Yumurí'],
    estado: 'R',
    motivo: 'El grupo no confirmó la cantidad de personas a tiempo',
  },
  {
    clave: 'cristo-rey',
    nombreIglesia: 'Iglesia Evangélica Cristo Rey de Matanzas',
    nombreContacto: 'Pastora Odalys Benítez',
    telefonoContacto: '+53 5263 0458',
    inicio: -120,
    fin: -117,
    cantPersonas: 90,
    habitaciones: [
      'Albergue de Varones',
      'Albergue de Hembras',
      'Habitación Ceiba',
    ],
    observaciones: 'Campamento de niños con sus maestros',
    estado: 'F',
  },
  {
    clave: 'los-arabos',
    nombreIglesia: 'Iglesia Bautista Emanuel de Los Arabos',
    nombreContacto: 'Pastor Rolando Quintana',
    telefonoContacto: '+53 5427 8810',
    inicio: -95,
    fin: -92,
    cantPersonas: 85,
    habitaciones: [
      'Albergue de Varones',
      'Albergue de Hembras',
      'Cabaña Las Palmas',
    ],
    estado: 'C',
    aprobadaAntes: true,
    motivo: 'Suspendido por el paso de una tormenta tropical',
  },
  {
    clave: 'getsemani',
    nombreIglesia: 'Iglesia Bautista Getsemaní de Matanzas',
    nombreContacto: 'Pastor Raúl Hernández',
    telefonoContacto: '+53 5234 1187',
    emailContacto: 'getsemani.matanzas@example.com',
    inicio: -60,
    fin: -56,
    cantPersonas: 120,
    habitaciones: [
      'Albergue de Varones',
      'Albergue de Hembras',
      'Dormitorio El Valle',
      'Cabaña El Yumurí',
      'Habitación Pastoral',
    ],
    observaciones: 'Retiro de verano de la congregación',
    estado: 'F',
  },
  {
    clave: 'metodista-cardenas',
    nombreIglesia: 'Iglesia Metodista de Cárdenas',
    nombreContacto: 'Pastora Marisol Pérez',
    telefonoContacto: '+53 5381 4420',
    inicio: -35,
    fin: -32,
    cantPersonas: 95,
    habitaciones: [
      'Albergue de Varones',
      'Albergue de Hembras',
      'Cabaña Los Mangos',
      'Habitación Pastoral',
    ],
    observaciones: 'Encuentro de jóvenes del distrito',
    estado: 'F',
  },
  {
    clave: 'presbiteriana-colon',
    nombreIglesia: 'Iglesia Presbiteriana Reformada de Colón',
    nombreContacto: 'Anciano Jorge Luis Díaz',
    telefonoContacto: '+53 5462 0913',
    emailContacto: 'presbiteriana.colon@example.com',
    inicio: -14,
    fin: -11,
    cantPersonas: 85,
    habitaciones: [
      'Albergue de Varones',
      'Albergue de Hembras',
      'Habitación Ceiba',
    ],
    estado: 'F',
  },
  {
    clave: 'asambleas-jovellanos',
    nombreIglesia: 'Asambleas de Dios de Jovellanos',
    nombreContacto: 'Pastor Yoandry Castillo',
    telefonoContacto: '+53 5598 2276',
    inicio: -1,
    fin: 2,
    cantPersonas: 100,
    habitaciones: [
      'Albergue de Varones',
      'Albergue de Hembras',
      'Cabaña Los Mangos',
      'Habitación Pastoral',
    ],
    observaciones:
      'Campamento de matrimonios; llevan su propio equipo de audio',
    estado: 'A',
  },
  {
    clave: 'ebenezer',
    nombreIglesia: 'Iglesia Bautista Ebenezer de Limonar',
    nombreContacto: 'Pastor Daniel Rodríguez',
    telefonoContacto: '+53 5317 6640',
    emailContacto: 'ebenezer.limonar@example.com',
    inicio: 10,
    fin: 14,
    cantPersonas: 110,
    habitaciones: [
      'Albergue de Varones',
      'Albergue de Hembras',
      'Cabaña Los Mangos',
      'Cabaña Las Palmas',
      'Habitación Pastoral',
    ],
    observaciones: 'Retiro anual; necesitan el salón para el culto de clausura',
    estado: 'A',
  },
  {
    clave: 'fuente-vida',
    nombreIglesia: 'Iglesia Cristiana Fuente de Vida de Varadero',
    nombreContacto: 'Hermana Lisandra Gómez',
    telefonoContacto: '+53 5240 8851',
    inicio: 12,
    fin: 15,
    cantPersonas: 90,
    habitaciones: [
      'Albergue de Varones',
      'Albergue de Hembras',
      'Cabaña El Yumurí',
    ],
    observaciones: 'Si no hay fechas, pueden moverse una semana',
    estado: 'P',
  },
  {
    clave: 'iglesia-dios',
    nombreIglesia: 'Iglesia de Dios de Pedro Betancourt',
    nombreContacto: 'Pastor Ernesto Valdés',
    telefonoContacto: '+53 5476 3302',
    inicio: 13,
    fin: 16,
    cantPersonas: 80,
    habitaciones: [
      'Dormitorio El Valle',
      'Cabaña Las Palmas',
      'Cabaña Los Mangos',
    ],
    estado: 'P',
  },
  {
    clave: 'jovenes-cienfuegos',
    nombreIglesia: 'Iglesia Bautista Peniel de Cienfuegos',
    nombreContacto: 'Pastor Alexis Morales',
    telefonoContacto: '+53 5629 1145',
    inicio: 20,
    fin: 22,
    cantPersonas: 80,
    habitaciones: ['Albergue de Varones', 'Albergue de Hembras'],
    estado: 'R',
    motivo:
      'No se recibió la confirmación del grupo ni el depósito en el plazo acordado',
  },
  {
    clave: 'nazareno-cardenas',
    nombreIglesia: 'Iglesia del Nazareno de Cárdenas',
    nombreContacto: 'Hermano Reinier Suárez',
    telefonoContacto: '+53 5308 7719',
    inicio: 25,
    fin: 27,
    cantPersonas: 85,
    habitaciones: [
      'Dormitorio El Valle',
      'Cabaña El Yumurí',
      'Cabaña Las Palmas',
    ],
    estado: 'C',
    motivo: 'Solicitud duplicada: la iglesia pidió de nuevo con otras fechas',
  },
  {
    clave: 'pinos-nuevos',
    nombreIglesia: 'Iglesia Evangélica Pinos Nuevos de Colón',
    nombreContacto: 'Pastora Idania Fernández',
    telefonoContacto: '+53 5487 5530',
    emailContacto: 'pinosnuevos.colon@example.com',
    inicio: 30,
    fin: 33,
    cantPersonas: 105,
    habitaciones: [
      'Albergue de Varones',
      'Albergue de Hembras',
      'Habitación Ceiba',
      'Habitación Pastoral',
      'Cabaña Las Palmas',
    ],
    estado: 'A',
  },
  {
    clave: 'episcopal',
    nombreIglesia: 'Iglesia Episcopal San Lucas de Matanzas',
    nombreContacto: 'Reverendo Osvaldo León',
    telefonoContacto: '+53 5213 9086',
    inicio: 31,
    fin: 34,
    cantPersonas: 80,
    habitaciones: [
      'Dormitorio El Valle',
      'Cabaña El Yumurí',
      'Cabaña Las Palmas',
    ],
    estado: 'R',
    rechazadaAlAprobar: 'pinos-nuevos',
    motivo:
      'Las fechas se asignaron a la Iglesia Evangélica Pinos Nuevos de Colón, que lo pidió antes',
  },
  {
    clave: 'nueva-esperanza',
    nombreIglesia: 'Ministerio Juvenil Nueva Esperanza de Jagüey Grande',
    nombreContacto: 'Hermana Dayana Ruiz',
    telefonoContacto: '+53 5355 4418',
    emailContacto: 'nuevaesperanza.jaguey@example.com',
    inicio: 45,
    fin: 48,
    cantPersonas: 130,
    habitaciones: [
      'Albergue de Varones',
      'Albergue de Hembras',
      'Dormitorio El Valle',
      'Cabaña Los Mangos',
      'Habitación Ceiba',
    ],
    observaciones: 'Campamento juvenil; piden una noche de fogata',
    estado: 'P',
  },
  {
    clave: 'adventista',
    nombreIglesia: 'Iglesia Adventista del Séptimo Día de Unión de Reyes',
    nombreContacto: 'Pastor Lázaro Medina',
    telefonoContacto: '+53 5441 2093',
    inicio: 60,
    fin: 63,
    cantPersonas: 90,
    habitaciones: [
      'Albergue de Varones',
      'Albergue de Hembras',
      'Cabaña El Yumurí',
    ],
    observaciones: 'Piden el salón el sábado por la noche para un concierto',
    estado: 'A',
  },
  {
    clave: 'betel',
    nombreIglesia: 'Iglesia Bautista Betel de Perico',
    nombreContacto: 'Pastor Michel Acosta',
    telefonoContacto: '+53 5572 6621',
    inicio: 75,
    fin: 78,
    cantPersonas: 95,
    habitaciones: [
      'Albergue de Varones',
      'Albergue de Hembras',
      'Habitación Pastoral',
    ],
    estado: 'C',
    aprobadaAntes: true,
    motivo: 'La iglesia pospuso el retiro por falta de transporte',
  },
  {
    clave: 'getsemani-varadero',
    nombreIglesia: 'Iglesia Metodista Getsemaní de Varadero',
    nombreContacto: 'Pastor Henry Almeida',
    telefonoContacto: '+53 5301 9925',
    emailContacto: 'getsemani.varadero@example.com',
    inicio: 105,
    fin: 109,
    cantPersonas: 120,
    habitaciones: [
      'Albergue de Varones',
      'Albergue de Hembras',
      'Dormitorio El Valle',
      'Habitación Pastoral',
    ],
    observaciones: 'Congreso de jóvenes metodistas de la provincia',
    estado: 'A',
  },
  {
    clave: 'calimete',
    nombreIglesia: 'Iglesia de Dios de la Profecía de Calimete',
    nombreContacto: 'Hermana Yudith Cabrera',
    telefonoContacto: '+53 5285 4471',
    inicio: 130,
    fin: 133,
    cantPersonas: 80,
    habitaciones: [
      'Dormitorio El Valle',
      'Cabaña El Yumurí',
      'Habitación Ceiba',
    ],
    observaciones: 'Encuentro de mujeres; preguntan si hay cocina disponible',
    estado: 'P',
  },
  {
    clave: 'aniversario-matanzas',
    nombreIglesia: 'Primera Iglesia Bautista de Matanzas',
    nombreContacto: 'Pastor Ariel Domínguez',
    telefonoContacto: '+53 5244 6603',
    emailContacto: 'primerabautista.matanzas@example.com',
    inicio: 165,
    fin: 169,
    cantPersonas: 140,
    habitaciones: [
      'Albergue de Varones',
      'Albergue de Hembras',
      'Dormitorio El Valle',
      'Cabaña Los Mangos',
      'Habitación Pastoral',
    ],
    observaciones: 'Retiro por el aniversario de la iglesia',
    estado: 'A',
  },
];

/** Habitación cuyo precio sube después de crear las reservas. */
export const CAMBIO_PRECIO_DEMO = {
  habitacion: 'Cabaña Los Mangos',
  precioNuevo: 40,
};
