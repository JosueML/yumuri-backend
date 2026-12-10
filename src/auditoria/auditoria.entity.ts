import {
  Column,
  CreateDateColumn,
  Entity,
  PrimaryGeneratedColumn,
} from 'typeorm';

@Entity('auditoria')
export class Auditoria {
  @PrimaryGeneratedColumn()
  id: number;

  @Column({ type: 'text' })
  accion: string;

  @Column({ type: 'text', nullable: true })
  recurso: string;

  @Column({ type: 'json', nullable: true })
  payload?: Record<string, any>;

  @Column({ type: 'int', nullable: true })
  actorId?: number;

  @Column({ type: 'text', nullable: true })
  actorEmail?: string;

  @Column({ type: 'text', nullable: true })
  actorRol?: string;

  @Column({ type: 'text', nullable: true })
  ip?: string;

  @Column({ type: 'text', nullable: true })
  userAgent?: string;

  @CreateDateColumn()
  fecha: Date;
}
