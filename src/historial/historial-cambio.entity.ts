import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
} from 'typeorm';

export type AccionHistorial =
  'crear' | 'actualizar' | 'eliminar' | 'decision_precio';

export type CambiosHistorial = Record<
  string,
  { antes: unknown; despues: unknown }
>;

/**
 * Registro inmutable de cada cambio en los datos: qué entidad, qué campos
 * (valor antes y después), quién, cuándo y por qué.
 */
@Entity('historial_cambio')
@Index('IDX_historial_entidad', ['entidad', 'entidadId'])
export class HistorialCambio {
  @PrimaryGeneratedColumn()
  id: number;

  @Column({ type: 'text' })
  entidad: string;

  @Column({ type: 'int' })
  entidadId: number;

  /** Reserva a la que pertenece el cambio (la propia reserva o una de sus líneas). */
  @Index('IDX_historial_reservacion')
  @Column({ type: 'int', nullable: true })
  reservacionId?: number | null;

  @Column({ type: 'text' })
  accion: AccionHistorial;

  @Column({ type: 'json' })
  cambios: CambiosHistorial;

  @Column({ type: 'int', nullable: true })
  actorId?: number;

  @Column({ type: 'text', nullable: true })
  actorEmail?: string;

  @Column({ type: 'text', nullable: true })
  motivo?: string;

  /** IP de origen cuando el cambio llega sin usuario (solicitudes públicas). */
  @Column({ type: 'text', nullable: true })
  ip?: string | null;

  @CreateDateColumn()
  fecha: Date;
}
