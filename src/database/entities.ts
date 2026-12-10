import { HistorialSubscriber } from '../historial/historial.subscriber';
import { Auditoria } from '../auditoria/auditoria.entity';
import { User } from '../auth/entities/user.entity';
import { Comida } from '../comidas/entities/comida.entity';
import { Habitacione } from '../habitaciones/entities/habitacione.entity';
import { HistorialCambio } from '../historial/historial-cambio.entity';
import { ReservaComida } from '../reservaciones/entities/reserva-comida.entity';
import { ReservaHabitacion } from '../reservaciones/entities/reserva-habitacion.entity';
import { Reservacione } from '../reservaciones/entities/reservacione.entity';

/** Todas las entidades de la app: la usan Nest y la CLI de migraciones. */
export const ENTITIES = [
  Comida,
  Habitacione,
  Reservacione,
  ReservaHabitacion,
  ReservaComida,
  User,
  Auditoria,
  HistorialCambio,
];

/** Registran el historial de cambios de las entidades de negocio. */
export const SUBSCRIBERS = [HistorialSubscriber];
