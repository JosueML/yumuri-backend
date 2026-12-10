import {
  Column,
  CreateDateColumn,
  Entity,
  ManyToMany,
  PrimaryGeneratedColumn,
  Unique,
  UpdateDateColumn,
} from 'typeorm';
import { Reservacione } from '../../reservaciones/entities/reservacione.entity';
import { decimalTransformer } from './decimal.transformer';

@Entity('comida')
// Un mismo identificador (p. ej. D1) no puede repetirse dentro del menú.
@Unique('UQ_comida_tipoMenu_numeroItem', ['tipoMenu', 'numeroItem'])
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

  @ManyToMany(() => Reservacione, (reservacione) => reservacione.comidas)
  reservaciones?: Reservacione[];

  @CreateDateColumn()
  fechaCreacion: Date;

  @UpdateDateColumn()
  fechaModificacion: Date;
}
