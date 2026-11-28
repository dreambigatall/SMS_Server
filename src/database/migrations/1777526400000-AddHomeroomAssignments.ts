import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddHomeroomAssignments1777526400000 implements MigrationInterface {
  name = 'AddHomeroomAssignments1777526400000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE "homeroom_assignments" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "status" character varying(20) NOT NULL DEFAULT 'PENDING',
        "createdAt" timestamptz NOT NULL DEFAULT now(),
        "updatedAt" timestamptz NOT NULL DEFAULT now(),
        "createdById" uuid,
        "updatedById" uuid,
        "deletedAt" timestamptz,
        "schoolId" uuid NOT NULL,
        "teacherId" uuid NOT NULL,
        "sectionId" uuid NOT NULL,
        "academicYearId" uuid NOT NULL,
        "academicTermId" uuid,
        CONSTRAINT "PK_homeroom_assignments_id" PRIMARY KEY ("id"),
        CONSTRAINT "FK_homeroom_assignments_school" FOREIGN KEY ("schoolId") REFERENCES "schools"("id") ON DELETE CASCADE ON UPDATE NO ACTION,
        CONSTRAINT "FK_homeroom_assignments_teacher" FOREIGN KEY ("teacherId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE NO ACTION,
        CONSTRAINT "FK_homeroom_assignments_section" FOREIGN KEY ("sectionId") REFERENCES "sections"("id") ON DELETE CASCADE ON UPDATE NO ACTION,
        CONSTRAINT "FK_homeroom_assignments_academic_year" FOREIGN KEY ("academicYearId") REFERENCES "academic_years"("id") ON DELETE CASCADE ON UPDATE NO ACTION,
        CONSTRAINT "FK_homeroom_assignments_academic_term" FOREIGN KEY ("academicTermId") REFERENCES "academic_terms"("id") ON DELETE CASCADE ON UPDATE NO ACTION
      )
    `);

    await queryRunner.query(`
      CREATE INDEX "IDX_homeroom_assignments_school_year"
      ON "homeroom_assignments" ("schoolId", "academicYearId")
    `);

    await queryRunner.query(`
      CREATE INDEX "IDX_homeroom_assignments_teacher"
      ON "homeroom_assignments" ("teacherId")
    `);

    await queryRunner.query(`
      CREATE UNIQUE INDEX "IDX_homeroom_assignments_year_scope"
      ON "homeroom_assignments" ("sectionId", "academicYearId")
      WHERE "academicTermId" IS NULL AND "deletedAt" IS NULL
    `);

    await queryRunner.query(`
      CREATE UNIQUE INDEX "IDX_homeroom_assignments_term_scope"
      ON "homeroom_assignments" ("sectionId", "academicYearId", "academicTermId")
      WHERE "academicTermId" IS NOT NULL AND "deletedAt" IS NULL
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `DROP INDEX IF EXISTS "IDX_homeroom_assignments_term_scope"`,
    );
    await queryRunner.query(
      `DROP INDEX IF EXISTS "IDX_homeroom_assignments_year_scope"`,
    );
    await queryRunner.query(
      `DROP INDEX IF EXISTS "IDX_homeroom_assignments_teacher"`,
    );
    await queryRunner.query(
      `DROP INDEX IF EXISTS "IDX_homeroom_assignments_school_year"`,
    );
    await queryRunner.query(`DROP TABLE IF EXISTS "homeroom_assignments"`);
  }
}
