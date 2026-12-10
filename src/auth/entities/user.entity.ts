import {
  Column,
  CreateDateColumn,
  DeleteDateColumn,
  Entity,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';
import type { Rol } from '../roles';

@Entity('usuario')
export class User {
  @PrimaryGeneratedColumn()
  id: number;

  @Column({ type: 'text', unique: true })
  email: string;

  /** No se carga en las consultas salvo que se pida explícitamente. */
  @Column({ type: 'text', select: false })
  passwordHash: string;

  @Column({ type: 'text', nullable: true })
  nombre?: string;

  @Column({ type: 'text', default: 'viewer' })
  rol: Rol;

  @CreateDateColumn()
  fechaCreacion: Date;

  @UpdateDateColumn()
  fechaModificacion: Date;

  @DeleteDateColumn()
  fechaEliminacion?: Date | null;
}
