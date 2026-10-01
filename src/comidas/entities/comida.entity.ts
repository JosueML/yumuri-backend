import {
  Column,
  CreateDateColumn,
  Entity,
  ManyToMany,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';
import { Reservacione } from '../../reservaciones/entities/reservacione.entity';

@Entity('comida')
export class Comida {
  @PrimaryGeneratedColumn()
  id: number;

  @Column({ type: 'text' })
  tipoMenu: 'D' | 'M' | 'C';

  @Column({ type: 'int' })
  numeroItem: number;

  @Column({ type: 'text' })
  nombre: string;

  @Column({ type: 'text', nullable: true })
  descripcion?: string;

  @Column({ type: 'float', default: 0 })
  precioActual: number;

  @Column({ type: 'boolean', default: true })
  activo: boolean;

  @ManyToMany(() => Reservacione, (reservacione) => reservacione.comidas)
  reservaciones?: Reservacione[];

  @CreateDateColumn({ type: 'datetime' })
  fechaCreacion: Date;

  @UpdateDateColumn({ type: 'datetime' })
  fechaModificacion: Date;
}
