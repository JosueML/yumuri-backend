import {
  Column,
  CreateDateColumn,
  Entity,
  JoinTable,
  ManyToMany,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';
import { Comida } from '../../comidas/entities/comida.entity';
import { Habitacione } from '../../habitaciones/entities/habitacione.entity';

export class ComidaAsignada {
  fecha: string;
  tipoMenu: 'D' | 'M' | 'C';
  ordenDia: number;
  comidaId: number;
}

@Entity('reservacion')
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
  emailContacto?: string;

  @Column({ type: 'date' })
  fechaInicio: string;

  @Column({ type: 'date' })
  fechaFin: string;

  @Column({ type: 'int' })
  cantPersonas: number;

  @Column({ type: 'text', nullable: true })
  observaciones?: string;

  @Column({ type: 'text', default: 'P' })
  estado: 'P' | 'A' | 'R' | 'C' | 'F';

  // Sin cascade: guardar una reserva solo actualiza la tabla intermedia,
  // nunca crea ni modifica comidas.
  @ManyToMany(() => Comida, (comida) => comida.reservaciones, {
    eager: true,
  })
  @JoinTable({ name: 'reservacion_comida' })
  comidas: Comida[];

  // Sin cascade: guardar una reserva no crea ni modifica habitaciones.
  @ManyToMany(() => Habitacione, (habitacion) => habitacion.reservaciones, {
    eager: true,
  })
  @JoinTable({ name: 'reservacion_habitacion' })
  habitaciones: Habitacione[];

  @Column({ type: 'json', nullable: true })
  comidasAsignadas: ComidaAsignada[];

  @CreateDateColumn()
  fechaCreacion: Date;

  @UpdateDateColumn()
  fechaModificacion: Date;
}
