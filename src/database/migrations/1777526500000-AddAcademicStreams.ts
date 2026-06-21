import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddAcademicStreams1777526500000 implements MigrationInterface {
  name = 'AddAcademicStreams1777526500000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE "academic_streams" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "status" character varying(20) NOT NULL DEFAULT 'PENDING',
        "createdAt" timestamptz NOT NULL DEFAULT now(),
        "updatedAt" timestamptz NOT NULL DEFAULT now(),
        "createdById" uuid,
        "updatedById" uuid,
        "deletedAt" timestamptz,
        "schoolId" uuid NOT NULL,
        "classLevelId" uuid NOT NULL,
        "name" character varying(80) NOT NULL,
        "code" character varying(30),
        "description" character varying(255),
        CONSTRAINT "PK_academic_streams_id" PRIMARY KEY ("id"),
        CONSTRAINT "FK_academic_streams_school" FOREIGN KEY ("schoolId") REFERENCES "schools"("id") ON DELETE CASCADE ON UPDATE NO ACTION,
        CONSTRAINT "FK_academic_streams_class_level" FOREIGN KEY ("classLevelId") REFERENCES "class_levels"("id") ON DELETE CASCADE ON UPDATE NO ACTION
      )
    `);

    await queryRunner.query(`
      CREATE INDEX "IDX_academic_streams_school_class_level"
      ON "academic_streams" ("schoolId", "classLevelId")
    `);

    await queryRunner.query(`
      CREATE UNIQUE INDEX "IDX_academic_streams_school_class_level_name"
      ON "academic_streams" ("schoolId", "classLevelId", "name")
      WHERE "deletedAt" IS NULL
    `);

    await queryRunner.query(`
      CREATE UNIQUE INDEX "IDX_academic_streams_school_class_level_code"
      ON "academic_streams" ("schoolId", "classLevelId", "code")
      WHERE "code" IS NOT NULL AND "deletedAt" IS NULL
    `);

    await queryRunner.query(`
      ALTER TABLE "sections"
      ADD "streamId" uuid
    `);

    await queryRunner.query(`
      ALTER TABLE "sections"
      ADD CONSTRAINT "FK_sections_stream"
      FOREIGN KEY ("streamId") REFERENCES "academic_streams"("id")
      ON DELETE SET NULL ON UPDATE NO ACTION
    `);

    await queryRunner.query(`
      CREATE INDEX "IDX_sections_school_stream"
      ON "sections" ("schoolId", "streamId")
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `DROP INDEX IF EXISTS "IDX_sections_school_stream"`,
    );
    await queryRunner.query(`
      ALTER TABLE "sections"
      DROP CONSTRAINT IF EXISTS "FK_sections_stream"
    `);
    await queryRunner.query(`
      ALTER TABLE "sections"
      DROP COLUMN IF EXISTS "streamId"
    `);
    await queryRunner.query(
      `DROP INDEX IF EXISTS "IDX_academic_streams_school_class_level_code"`,
    );
    await queryRunner.query(
      `DROP INDEX IF EXISTS "IDX_academic_streams_school_class_level_name"`,
    );
    await queryRunner.query(
      `DROP INDEX IF EXISTS "IDX_academic_streams_school_class_level"`,
    );
    await queryRunner.query(`DROP TABLE IF EXISTS "academic_streams"`);
  }
}
