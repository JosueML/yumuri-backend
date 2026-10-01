import {
  Column,
  CreateDateColumn,
  Entity,
  ManyToMany,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';
import { Reservacione } from '../../reservaciones/entities/reservacione.entity';

@Entity('habitacion')
export class Habitacione {
  @PrimaryGeneratedColumn()
  id: number;

  @Column({ type: 'text' })
  nombre: string;

  @Column({ type: 'boolean', default: false })
  aireAcondicionado: boolean;

  @Column({ type: 'int' })
  capacidadMax: number;

  @Column({ type: 'text', nullable: true })
  descripcion?: string;

  @Column({ type: 'float', default: 0 })
  precioActual: number;

  @Column({ type: 'boolean', default: true })
  activo: boolean;

  @ManyToMany(() => Reservacione, (reservacione) => reservacione.habitaciones)
  reservaciones?: Reservacione[];

  @CreateDateColumn({ type: 'datetime' })
  fechaCreacion: Date;

  @UpdateDateColumn({ type: 'datetime' })
  fechaModificacion: Date;
}
