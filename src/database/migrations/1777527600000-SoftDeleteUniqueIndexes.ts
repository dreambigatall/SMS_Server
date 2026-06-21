import { MigrationInterface, QueryRunner } from 'typeorm';

export class SoftDeleteUniqueIndexes1777527600000 implements MigrationInterface {
  name = 'SoftDeleteUniqueIndexes1777527600000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "roles" DROP CONSTRAINT IF EXISTS "UQ_roles_school_name"`,
    );
    await queryRunner.query(
      `ALTER TABLE "subjects" DROP CONSTRAINT IF EXISTS "UQ_subjects_school_code"`,
    );
    await queryRunner.query(
      `ALTER TABLE "section_enrollments" DROP CONSTRAINT IF EXISTS "UQ_section_enrollments_student_year"`,
    );

    await queryRunner.query(`
      CREATE UNIQUE INDEX IF NOT EXISTS "IDX_roles_school_name_active"
      ON "roles" ("schoolId", "name")
      WHERE "deletedAt" IS NULL
    `);
    await queryRunner.query(`
      CREATE UNIQUE INDEX IF NOT EXISTS "IDX_subjects_school_code_active"
      ON "subjects" ("schoolId", "code")
      WHERE "deletedAt" IS NULL
    `);
    await queryRunner.query(`
      CREATE UNIQUE INDEX IF NOT EXISTS "IDX_section_enrollments_student_year_active"
      ON "section_enrollments" ("studentId", "academicYearId")
      WHERE "deletedAt" IS NULL
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `DROP INDEX IF EXISTS "IDX_section_enrollments_student_year_active"`,
    );
    await queryRunner.query(
      `DROP INDEX IF EXISTS "IDX_subjects_school_code_active"`,
    );
    await queryRunner.query(
      `DROP INDEX IF EXISTS "IDX_roles_school_name_active"`,
    );

    await queryRunner.query(`
      ALTER TABLE "section_enrollments"
      ADD CONSTRAINT "UQ_section_enrollments_student_year"
      UNIQUE ("studentId", "academicYearId")
    `);
    await queryRunner.query(`
      ALTER TABLE "subjects"
      ADD CONSTRAINT "UQ_subjects_school_code"
      UNIQUE ("schoolId", "code")
    `);
    await queryRunner.query(`
      ALTER TABLE "roles"
      ADD CONSTRAINT "UQ_roles_school_name"
      UNIQUE ("schoolId", "name")
    `);
  }
}
