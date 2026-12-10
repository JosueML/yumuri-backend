import {
  Column,
  CreateDateColumn,
  Entity,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
  Unique,
  UpdateDateColumn,
} from 'typeorm';
import { decimalTransformer } from '../../comidas/entities/decimal.transformer';
import { Habitacione } from '../../habitaciones/entities/habitacione.entity';
import { Reservacione } from './reservacione.entity';

/**
 * Habitación incluida en una reserva, con el precio y las condiciones que
 * tenía cuando se añadió. Si la habitación cambia después, esta línea no
 * cambia salvo que se decida aplicar el precio nuevo.
 */
@Entity('reserva_habitacion')
@Unique('UQ_reserva_habitacion', ['reservacionId', 'habitacionId'])
export class ReservaHabitacion {
  @PrimaryGeneratedColumn()
  id: number;

  @Column({ type: 'int' })
  reservacionId: number;

  @ManyToOne(() => Reservacione, (reserva) => reserva.habitaciones, {
    onDelete: 'CASCADE',
    orphanedRowAction: 'delete',
  })
  @JoinColumn({ name: 'reservacionId' })
  reservacion?: Reservacione;

  @Column({ type: 'int' })
  habitacionId: number;

  @ManyToOne(() => Habitacione, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'habitacionId' })
  habitacion?: Habitacione;

  @Column({ type: 'text' })
  nombre: string;

  @Column({ type: 'int' })
  capacidadMax: number;

  @Column({ type: 'boolean' })
  aireAcondicionado: boolean;

  @Column({
    type: 'decimal',
    precision: 10,
    scale: 2,
    transformer: decimalTransformer,
  })
  precioNoche: number;

  @CreateDateColumn()
  fechaCreacion: Date;

  @UpdateDateColumn()
  fechaModificacion: Date;

  /** Calculados al responder (no se guardan). */
  noches?: number;
  subtotal?: number;
}
