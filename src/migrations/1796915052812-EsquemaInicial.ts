import { MigrationInterface, QueryRunner } from 'typeorm';

export class EsquemaInicial1796915052812 implements MigrationInterface {
  name = 'EsquemaInicial1796915052812';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE TABLE "auditoria" ("id" SERIAL NOT NULL, "accion" text NOT NULL, "recurso" text, "payload" json, "actorId" integer, "actorEmail" text, "actorRol" text, "ip" text, "userAgent" text, "fecha" TIMESTAMP NOT NULL DEFAULT now(), CONSTRAINT "PK_135fe98308816fe3a2d458e6637" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE TABLE "usuario" ("id" SERIAL NOT NULL, "email" text NOT NULL, "passwordHash" text NOT NULL, "nombre" text, "rol" text NOT NULL DEFAULT 'viewer', "fechaCreacion" TIMESTAMP NOT NULL DEFAULT now(), "fechaModificacion" TIMESTAMP NOT NULL DEFAULT now(), CONSTRAINT "UQ_2863682842e688ca198eb25c124" UNIQUE ("email"), CONSTRAINT "PK_a56c58e5cabaa04fb2c98d2d7e2" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE TABLE "habitacion" ("id" SERIAL NOT NULL, "nombre" text NOT NULL, "aireAcondicionado" boolean NOT NULL DEFAULT false, "capacidadMax" integer NOT NULL, "descripcion" text, "precioActual" numeric(10,2) NOT NULL DEFAULT '0', "activo" boolean NOT NULL DEFAULT true, "fechaCreacion" TIMESTAMP NOT NULL DEFAULT now(), "fechaModificacion" TIMESTAMP NOT NULL DEFAULT now(), CONSTRAINT "PK_73bc53f59f307a6e3a405ff0fec" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE TABLE "reservacion" ("id" SERIAL NOT NULL, "nombreIglesia" text NOT NULL, "nombreContacto" text NOT NULL, "telefonoContacto" text NOT NULL, "emailContacto" text, "fechaInicio" date NOT NULL, "fechaFin" date NOT NULL, "cantPersonas" integer NOT NULL, "observaciones" text, "estado" text NOT NULL DEFAULT 'P', "comidasAsignadas" json, "fechaCreacion" TIMESTAMP NOT NULL DEFAULT now(), "fechaModificacion" TIMESTAMP NOT NULL DEFAULT now(), CONSTRAINT "PK_d06a711d3b1d7f93809fbc1e02d" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE TABLE "comida" ("id" SERIAL NOT NULL, "tipoMenu" text NOT NULL, "numeroItem" integer NOT NULL, "nombre" text NOT NULL, "descripcion" text, "precioActual" numeric(10,2) NOT NULL DEFAULT '0', "activo" boolean NOT NULL DEFAULT true, "fechaCreacion" TIMESTAMP NOT NULL DEFAULT now(), "fechaModificacion" TIMESTAMP NOT NULL DEFAULT now(), CONSTRAINT "UQ_comida_tipoMenu_numeroItem" UNIQUE ("tipoMenu", "numeroItem"), CONSTRAINT "PK_705d720e1093def923dfaf61780" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE TABLE "reservacion_comida" ("reservacionId" integer NOT NULL, "comidaId" integer NOT NULL, CONSTRAINT "PK_58198154d78e0f5d7e23d6b1756" PRIMARY KEY ("reservacionId", "comidaId"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_1cef5b9c5452aff429e6eb62d8" ON "reservacion_comida" ("reservacionId") `,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_99d48f34093290b59ca8936c9e" ON "reservacion_comida" ("comidaId") `,
    );
    await queryRunner.query(
      `CREATE TABLE "reservacion_habitacion" ("reservacionId" integer NOT NULL, "habitacionId" integer NOT NULL, CONSTRAINT "PK_12b978f3cd8a6f43cc704f1b964" PRIMARY KEY ("reservacionId", "habitacionId"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_a90c6e83cfc52a23b47a978d4e" ON "reservacion_habitacion" ("reservacionId") `,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_9e515b1e9d1fcfd60811e16496" ON "reservacion_habitacion" ("habitacionId") `,
    );
    await queryRunner.query(
      `ALTER TABLE "reservacion_comida" ADD CONSTRAINT "FK_1cef5b9c5452aff429e6eb62d8a" FOREIGN KEY ("reservacionId") REFERENCES "reservacion"("id") ON DELETE CASCADE ON UPDATE CASCADE`,
    );
    await queryRunner.query(
      `ALTER TABLE "reservacion_comida" ADD CONSTRAINT "FK_99d48f34093290b59ca8936c9e1" FOREIGN KEY ("comidaId") REFERENCES "comida"("id") ON DELETE NO ACTION ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "reservacion_habitacion" ADD CONSTRAINT "FK_a90c6e83cfc52a23b47a978d4e3" FOREIGN KEY ("reservacionId") REFERENCES "reservacion"("id") ON DELETE CASCADE ON UPDATE CASCADE`,
    );
    await queryRunner.query(
      `ALTER TABLE "reservacion_habitacion" ADD CONSTRAINT "FK_9e515b1e9d1fcfd60811e16496c" FOREIGN KEY ("habitacionId") REFERENCES "habitacion"("id") ON DELETE NO ACTION ON UPDATE NO ACTION`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "reservacion_habitacion" DROP CONSTRAINT "FK_9e515b1e9d1fcfd60811e16496c"`,
    );
    await queryRunner.query(
      `ALTER TABLE "reservacion_habitacion" DROP CONSTRAINT "FK_a90c6e83cfc52a23b47a978d4e3"`,
    );
    await queryRunner.query(
      `ALTER TABLE "reservacion_comida" DROP CONSTRAINT "FK_99d48f34093290b59ca8936c9e1"`,
    );
    await queryRunner.query(
      `ALTER TABLE "reservacion_comida" DROP CONSTRAINT "FK_1cef5b9c5452aff429e6eb62d8a"`,
    );
    await queryRunner.query(
      `DROP INDEX "public"."IDX_9e515b1e9d1fcfd60811e16496"`,
    );
    await queryRunner.query(
      `DROP INDEX "public"."IDX_a90c6e83cfc52a23b47a978d4e"`,
    );
    await queryRunner.query(`DROP TABLE "reservacion_habitacion"`);
    await queryRunner.query(
      `DROP INDEX "public"."IDX_99d48f34093290b59ca8936c9e"`,
    );
    await queryRunner.query(
      `DROP INDEX "public"."IDX_1cef5b9c5452aff429e6eb62d8"`,
    );
    await queryRunner.query(`DROP TABLE "reservacion_comida"`);
    await queryRunner.query(`DROP TABLE "comida"`);
    await queryRunner.query(`DROP TABLE "reservacion"`);
    await queryRunner.query(`DROP TABLE "habitacion"`);
    await queryRunner.query(`DROP TABLE "usuario"`);
    await queryRunner.query(`DROP TABLE "auditoria"`);
  }
}
