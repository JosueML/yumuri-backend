import {
  Column,
  CreateDateColumn,
  Entity,
  ManyToMany,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';
import { decimalTransformer } from '../../comidas/entities/decimal.transformer';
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

  @Column({
    type: 'decimal',
    precision: 10,
    scale: 2,
    default: 0,
    transformer: decimalTransformer,
  })
  precioActual: number;

  @Column({ type: 'boolean', default: true })
  activo: boolean;

  @ManyToMany(() => Reservacione, (reservacione) => reservacione.habitaciones)
  reservaciones?: Reservacione[];

  @CreateDateColumn()
  fechaCreacion: Date;

  @UpdateDateColumn()
  fechaModificacion: Date;
}
