import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Trazabilidad de precios y de cambios:
 * - Las habitaciones y comidas de cada reserva pasan a líneas propias
 *   (reserva_habitacion, reserva_comida) que guardan precio y condiciones.
 * - Historial de cambios (historial_cambio) y borrado lógico (fechaEliminacion).
 * - Restricción de exclusión: nunca dos reservas aprobadas o finalizadas en
 *   las mismas fechas.
 *
 * Los datos existentes se copian a las líneas nuevas con el precio que tienen
 * hoy las habitaciones y comidas, porque hasta ahora no se guardaba el precio
 * de cada reserva.
 */
export class TrazabilidadPrecios1796916987709 implements MigrationInterface {
  name = 'TrazabilidadPrecios1796916987709';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await this.comprobarFechasExclusivas(queryRunner);

    await queryRunner.query(
      `CREATE TABLE "historial_cambio" ("id" SERIAL NOT NULL, "entidad" text NOT NULL, "entidadId" integer NOT NULL, "reservacionId" integer, "accion" text NOT NULL, "cambios" json NOT NULL, "actorId" integer, "actorEmail" text, "motivo" text, "fecha" TIMESTAMP NOT NULL DEFAULT now(), CONSTRAINT "PK_5e6e138cbed95909c3806ba6a5e" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_historial_reservacion" ON "historial_cambio" ("reservacionId") `,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_historial_entidad" ON "historial_cambio" ("entidad", "entidadId") `,
    );
    await queryRunner.query(
      `CREATE TABLE "reserva_habitacion" ("id" SERIAL NOT NULL, "reservacionId" integer NOT NULL, "habitacionId" integer NOT NULL, "nombre" text NOT NULL, "capacidadMax" integer NOT NULL, "aireAcondicionado" boolean NOT NULL, "precioNoche" numeric(10,2) NOT NULL, "fechaCreacion" TIMESTAMP NOT NULL DEFAULT now(), "fechaModificacion" TIMESTAMP NOT NULL DEFAULT now(), CONSTRAINT "UQ_reserva_habitacion" UNIQUE ("reservacionId", "habitacionId"), CONSTRAINT "PK_8d08c5427b5901f80689665b02a" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE TABLE "reserva_comida" ("id" SERIAL NOT NULL, "reservacionId" integer NOT NULL, "comidaId" integer NOT NULL, "fecha" date NOT NULL, "tipoMenu" text NOT NULL, "ordenDia" integer NOT NULL, "numeroItem" integer NOT NULL, "nombre" text NOT NULL, "descripcion" text, "precioPersona" numeric(10,2) NOT NULL, "fechaCreacion" TIMESTAMP NOT NULL DEFAULT now(), "fechaModificacion" TIMESTAMP NOT NULL DEFAULT now(), CONSTRAINT "UQ_reserva_comida_turno" UNIQUE ("reservacionId", "fecha", "tipoMenu", "ordenDia"), CONSTRAINT "PK_25112e5ec34d6f40f2d044c7018" PRIMARY KEY ("id"))`,
    );

    // Datos existentes → líneas con precio.
    await queryRunner.query(
      `INSERT INTO "reserva_habitacion" ("reservacionId", "habitacionId", "nombre", "capacidadMax", "aireAcondicionado", "precioNoche", "fechaCreacion")
       SELECT rh."reservacionId", h."id", h."nombre", h."capacidadMax", h."aireAcondicionado", h."precioActual", r."fechaCreacion"
       FROM "reservacion_habitacion" rh
       JOIN "habitacion" h ON h."id" = rh."habitacionId"
       JOIN "reservacion" r ON r."id" = rh."reservacionId"`,
    );
    await queryRunner.query(
      `INSERT INTO "reserva_comida" ("reservacionId", "comidaId", "fecha", "tipoMenu", "ordenDia", "numeroItem", "nombre", "descripcion", "precioPersona", "fechaCreacion")
       SELECT DISTINCT ON (r."id", (a->>'fecha')::date, a->>'tipoMenu', (a->>'ordenDia')::int)
              r."id", c."id", (a->>'fecha')::date, a->>'tipoMenu', (a->>'ordenDia')::int,
              c."numeroItem", c."nombre", c."descripcion", c."precioActual", r."fechaCreacion"
       FROM "reservacion" r
       CROSS JOIN LATERAL json_array_elements(COALESCE(r."comidasAsignadas", '[]'::json)) a
       JOIN "comida" c ON c."id" = (a->>'comidaId')::int`,
    );

    await queryRunner.query(`DROP TABLE "reservacion_comida"`);
    await queryRunner.query(`DROP TABLE "reservacion_habitacion"`);
    await queryRunner.query(
      `ALTER TABLE "reservacion" DROP COLUMN "comidasAsignadas"`,
    );

    await queryRunner.query(
      `ALTER TABLE "usuario" ADD "fechaEliminacion" TIMESTAMP`,
    );
    await queryRunner.query(
      `ALTER TABLE "comida" ADD "fechaEliminacion" TIMESTAMP`,
    );
    await queryRunner.query(
      `ALTER TABLE "habitacion" ADD "fechaEliminacion" TIMESTAMP`,
    );
    await queryRunner.query(
      `ALTER TABLE "reservacion" ADD "motivoEstado" text`,
    );
    await queryRunner.query(
      `ALTER TABLE "reservacion" ADD "fechaEliminacion" TIMESTAMP`,
    );
    await queryRunner.query(
      `ALTER TABLE "reservacion" ADD CONSTRAINT "EXCL_reservacion_fechas_ocupadas" EXCLUDE USING gist (daterange("fechaInicio", "fechaFin") WITH &&) WHERE ("estado" IN ('A', 'F') AND "fechaEliminacion" IS NULL)`,
    );
    await queryRunner.query(
      `ALTER TABLE "reserva_habitacion" ADD CONSTRAINT "FK_99e31024045bf6389584d606d67" FOREIGN KEY ("reservacionId") REFERENCES "reservacion"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "reserva_habitacion" ADD CONSTRAINT "FK_49954acab48f913d2fa7004b642" FOREIGN KEY ("habitacionId") REFERENCES "habitacion"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "reserva_comida" ADD CONSTRAINT "FK_65d6bc32dd42caf42810817da79" FOREIGN KEY ("reservacionId") REFERENCES "reservacion"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "reserva_comida" ADD CONSTRAINT "FK_2223bcc4e30cd66b11f8c63a90b" FOREIGN KEY ("comidaId") REFERENCES "comida"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "reserva_comida" DROP CONSTRAINT "FK_2223bcc4e30cd66b11f8c63a90b"`,
    );
    await queryRunner.query(
      `ALTER TABLE "reserva_comida" DROP CONSTRAINT "FK_65d6bc32dd42caf42810817da79"`,
    );
    await queryRunner.query(
      `ALTER TABLE "reserva_habitacion" DROP CONSTRAINT "FK_49954acab48f913d2fa7004b642"`,
    );
    await queryRunner.query(
      `ALTER TABLE "reserva_habitacion" DROP CONSTRAINT "FK_99e31024045bf6389584d606d67"`,
    );
    await queryRunner.query(
      `ALTER TABLE "reservacion" DROP CONSTRAINT "EXCL_reservacion_fechas_ocupadas"`,
    );

    // Las filas con borrado lógico desaparecen al volver al esquema anterior.
    await queryRunner.query(
      `DELETE FROM "reservacion" WHERE "fechaEliminacion" IS NOT NULL`,
    );
    await queryRunner.query(
      `ALTER TABLE "reservacion" DROP COLUMN "fechaEliminacion"`,
    );
    await queryRunner.query(
      `ALTER TABLE "reservacion" DROP COLUMN "motivoEstado"`,
    );
    await queryRunner.query(
      `ALTER TABLE "habitacion" DROP COLUMN "fechaEliminacion"`,
    );
    await queryRunner.query(
      `ALTER TABLE "comida" DROP COLUMN "fechaEliminacion"`,
    );
    await queryRunner.query(
      `ALTER TABLE "usuario" DROP COLUMN "fechaEliminacion"`,
    );

    await queryRunner.query(
      `ALTER TABLE "reservacion" ADD "comidasAsignadas" json`,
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
      `INSERT INTO "reservacion_habitacion" ("reservacionId", "habitacionId")
       SELECT "reservacionId", "habitacionId" FROM "reserva_habitacion"`,
    );
    await queryRunner.query(
      `INSERT INTO "reservacion_comida" ("reservacionId", "comidaId")
       SELECT DISTINCT "reservacionId", "comidaId" FROM "reserva_comida"`,
    );
    await queryRunner.query(
      `UPDATE "reservacion" r SET "comidasAsignadas" = l."plan"
       FROM (
         SELECT "reservacionId", json_agg(json_build_object(
           'fecha', to_char("fecha", 'YYYY-MM-DD'), 'tipoMenu', "tipoMenu",
           'ordenDia', "ordenDia", 'comidaId', "comidaId")
           ORDER BY "fecha", "tipoMenu", "ordenDia") AS "plan"
         FROM "reserva_comida" GROUP BY "reservacionId"
       ) l
       WHERE l."reservacionId" = r."id"`,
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

    await queryRunner.query(`DROP TABLE "reserva_comida"`);
    await queryRunner.query(`DROP TABLE "reserva_habitacion"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_historial_entidad"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_historial_reservacion"`);
    await queryRunner.query(`DROP TABLE "historial_cambio"`);
  }

  /** Antes de la nueva regla podía haber reservas aprobadas que se cruzan. */
  private async comprobarFechasExclusivas(
    queryRunner: QueryRunner,
  ): Promise<void> {
    const choques = (await queryRunner.query(
      `SELECT a."id" AS "a", b."id" AS "b"
       FROM "reservacion" a
       JOIN "reservacion" b ON a."id" < b."id"
        AND a."fechaInicio" < b."fechaFin" AND b."fechaInicio" < a."fechaFin"
       WHERE a."estado" IN ('A', 'F') AND b."estado" IN ('A', 'F')`,
    )) as Array<{ a: number; b: number }>;

    if (choques.length > 0) {
      const pares = choques.map(({ a, b }) => `${a} y ${b}`).join(', ');
      throw new Error(
        `Hay reservas aprobadas o finalizadas con fechas que se cruzan (${pares}). ` +
          'Ahora solo puede haber una por fecha: cancela o rechaza las que sobren y vuelve a ejecutar la migración.',
      );
    }
  }
}
