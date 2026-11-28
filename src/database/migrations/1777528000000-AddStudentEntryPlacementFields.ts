import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddStudentEntryPlacementFields1777528000000
  implements MigrationInterface
{
  name = 'AddStudentEntryPlacementFields1777528000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "students"
      ADD COLUMN IF NOT EXISTS "entryAcademicYearId" uuid
    `);
    await queryRunner.query(`
      ALTER TABLE "students"
      ADD COLUMN IF NOT EXISTS "entryClassLevelId" uuid
    `);
    await queryRunner.query(`
      ALTER TABLE "students"
      ADD COLUMN IF NOT EXISTS "entryStreamId" uuid
    `);
    await queryRunner.query(`
      ALTER TABLE "students"
      ADD CONSTRAINT "FK_students_entry_academic_year"
      FOREIGN KEY ("entryAcademicYearId") REFERENCES "academic_years"("id")
      ON DELETE SET NULL ON UPDATE NO ACTION
    `);
    await queryRunner.query(`
      ALTER TABLE "students"
      ADD CONSTRAINT "FK_students_entry_class_level"
      FOREIGN KEY ("entryClassLevelId") REFERENCES "class_levels"("id")
      ON DELETE SET NULL ON UPDATE NO ACTION
    `);
    await queryRunner.query(`
      ALTER TABLE "students"
      ADD CONSTRAINT "FK_students_entry_stream"
      FOREIGN KEY ("entryStreamId") REFERENCES "academic_streams"("id")
      ON DELETE SET NULL ON UPDATE NO ACTION
    `);
    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS "IDX_students_school_entry_year_level"
      ON "students" ("schoolId", "entryAcademicYearId", "entryClassLevelId")
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `DROP INDEX IF EXISTS "IDX_students_school_entry_year_level"`,
    );
    await queryRunner.query(
      `ALTER TABLE "students" DROP CONSTRAINT IF EXISTS "FK_students_entry_stream"`,
    );
    await queryRunner.query(
      `ALTER TABLE "students" DROP CONSTRAINT IF EXISTS "FK_students_entry_class_level"`,
    );
    await queryRunner.query(
      `ALTER TABLE "students" DROP CONSTRAINT IF EXISTS "FK_students_entry_academic_year"`,
    );
    await queryRunner.query(
      `ALTER TABLE "students" DROP COLUMN IF EXISTS "entryStreamId"`,
    );
    await queryRunner.query(
      `ALTER TABLE "students" DROP COLUMN IF EXISTS "entryClassLevelId"`,
    );
    await queryRunner.query(
      `ALTER TABLE "students" DROP COLUMN IF EXISTS "entryAcademicYearId"`,
    );
  }
}
