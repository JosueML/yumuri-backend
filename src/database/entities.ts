import { Auditoria } from '../auditoria/auditoria.entity';
import { User } from '../auth/entities/user.entity';
import { Comida } from '../comidas/entities/comida.entity';
import { Habitacione } from '../habitaciones/entities/habitacione.entity';
import { Reservacione } from '../reservaciones/entities/reservacione.entity';

/** Todas las entidades de la app: la usan Nest y la CLI de migraciones. */
export const ENTITIES = [Comida, Habitacione, Reservacione, User, Auditoria];
