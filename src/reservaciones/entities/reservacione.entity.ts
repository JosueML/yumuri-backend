import {
  Column,
  CreateDateColumn,
  DeleteDateColumn,
  Entity,
  Exclusion,
  OneToMany,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';
import { ReservaComida } from './reserva-comida.entity';
import { ReservaHabitacion } from './reserva-habitacion.entity';

export type EstadoReserva = 'P' | 'A' | 'R' | 'C' | 'F';

export interface CostosReserva {
  noches: number;
  habitaciones: number;
  comidas: number;
  total: number;
}

@Entity('reservacion')
// En PostgreSQL la base de datos garantiza que dos reservas aprobadas o
// finalizadas nunca ocupen la misma fecha, aunque lleguen a la vez.
@Exclusion(
  'EXCL_reservacion_fechas_ocupadas',
  `USING gist (daterange("fechaInicio", "fechaFin") WITH &&) WHERE ("estado" IN ('A', 'F') AND "fechaEliminacion" IS NULL)`,
)
export class Reservacione {
  @PrimaryGeneratedColumn()
  id: number;

  @Column({ type: 'text' })
  nombreIglesia: string;

  @Column({ type: 'text' })
  nombreContacto: string;

  @Column({ type: 'text' })
  telefonoContacto: string;

  @Column({ type: 'text', nullable: true })
  emailContacto?: string | null;

  @Column({ type: 'date' })
  fechaInicio: string;

  @Column({ type: 'date' })
  fechaFin: string;

  @Column({ type: 'int' })
  cantPersonas: number;

  @Column({ type: 'text', nullable: true })
  observaciones?: string | null;

  @Column({ type: 'text', default: 'P' })
  estado: EstadoReserva;

  /** Motivo del último rechazo o cancelación. */
  @Column({ type: 'text', nullable: true })
  motivoEstado?: string | null;

  @OneToMany(() => ReservaHabitacion, (linea) => linea.reservacion, {
    cascade: ['insert', 'update'],
  })
  habitaciones: ReservaHabitacion[];

  @OneToMany(() => ReservaComida, (linea) => linea.reservacion, {
    cascade: ['insert', 'update'],
  })
  comidas: ReservaComida[];

  @CreateDateColumn()
  fechaCreacion: Date;

  @UpdateDateColumn()
  fechaModificacion: Date;

  @DeleteDateColumn()
  fechaEliminacion?: Date | null;

  /** Calculado al responder (no se guarda). */
  costos?: CostosReserva;
}
