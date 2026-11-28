import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddAcademicTermToTeacherAssignments1777526300000 implements MigrationInterface {
  name = 'AddAcademicTermToTeacherAssignments1777526300000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "teacher_assignments"
      DROP CONSTRAINT IF EXISTS "UQ_teacher_assignments_slot"
    `);

    await queryRunner.query(`
      ALTER TABLE "teacher_assignments"
      ADD "academicTermId" uuid
    `);

    await queryRunner.query(`
      ALTER TABLE "teacher_assignments"
      ADD CONSTRAINT "FK_teacher_assignments_academic_term"
      FOREIGN KEY ("academicTermId") REFERENCES "academic_terms"("id")
      ON DELETE CASCADE ON UPDATE NO ACTION
    `);

    await queryRunner.query(`
      CREATE UNIQUE INDEX "IDX_teacher_assignments_year_scope"
      ON "teacher_assignments" ("teacherId", "subjectId", "sectionId", "academicYearId")
      WHERE "academicTermId" IS NULL AND "deletedAt" IS NULL
    `);

    await queryRunner.query(`
      CREATE UNIQUE INDEX "IDX_teacher_assignments_term_scope"
      ON "teacher_assignments" ("teacherId", "subjectId", "sectionId", "academicYearId", "academicTermId")
      WHERE "academicTermId" IS NOT NULL AND "deletedAt" IS NULL
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `DROP INDEX IF EXISTS "IDX_teacher_assignments_term_scope"`,
    );
    await queryRunner.query(
      `DROP INDEX IF EXISTS "IDX_teacher_assignments_year_scope"`,
    );
    await queryRunner.query(`
      ALTER TABLE "teacher_assignments"
      DROP CONSTRAINT IF EXISTS "FK_teacher_assignments_academic_term"
    `);
    await queryRunner.query(`
      ALTER TABLE "teacher_assignments"
      DROP COLUMN IF EXISTS "academicTermId"
    `);
    await queryRunner.query(`
      ALTER TABLE "teacher_assignments"
      ADD CONSTRAINT "UQ_teacher_assignments_slot"
      UNIQUE ("teacherId", "subjectId", "sectionId", "academicYearId")
    `);
  }
}
