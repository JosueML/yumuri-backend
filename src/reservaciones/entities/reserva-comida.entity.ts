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
import { Comida } from '../../comidas/entities/comida.entity';
import { decimalTransformer } from '../../comidas/entities/decimal.transformer';
import { Reservacione } from './reservacione.entity';

/**
 * Una comida del plan de una reserva (qué se sirve, qué día y en qué turno)
 * con el precio por persona y los datos del menú vigentes al añadirla.
 */
@Entity('reserva_comida')
@Unique('UQ_reserva_comida_turno', [
  'reservacionId',
  'fecha',
  'tipoMenu',
  'ordenDia',
])
export class ReservaComida {
  @PrimaryGeneratedColumn()
  id: number;

  @Column({ type: 'int' })
  reservacionId: number;

  @ManyToOne(() => Reservacione, (reserva) => reserva.comidas, {
    onDelete: 'CASCADE',
    orphanedRowAction: 'delete',
  })
  @JoinColumn({ name: 'reservacionId' })
  reservacion?: Reservacione;

  @Column({ type: 'int' })
  comidaId: number;

  @ManyToOne(() => Comida, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'comidaId' })
  comida?: Comida;

  @Column({ type: 'date' })
  fecha: string;

  @Column({ type: 'text' })
  tipoMenu: 'D' | 'M' | 'C';

  @Column({ type: 'int' })
  ordenDia: number;

  @Column({ type: 'int' })
  numeroItem: number;

  @Column({ type: 'text' })
  nombre: string;

  @Column({ type: 'text', nullable: true })
  descripcion?: string | null;

  @Column({
    type: 'decimal',
    precision: 10,
    scale: 2,
    transformer: decimalTransformer,
  })
  precioPersona: number;

  @CreateDateColumn()
  fechaCreacion: Date;

  @UpdateDateColumn()
  fechaModificacion: Date;

  /** Calculados al responder (no se guardan). */
  personas?: number;
  subtotal?: number;
}
