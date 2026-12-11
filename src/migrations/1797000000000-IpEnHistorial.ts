import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Guarda la IP de origen en el historial de cambios, para auditar las
 * solicitudes públicas de reserva (que llegan sin usuario).
 */
export class IpEnHistorial1797000000000 implements MigrationInterface {
  name = 'IpEnHistorial1797000000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "historial_cambio" ADD "ip" text`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "historial_cambio" DROP COLUMN "ip"`);
  }
}
