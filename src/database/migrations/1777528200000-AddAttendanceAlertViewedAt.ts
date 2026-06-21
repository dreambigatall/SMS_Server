import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddAttendanceAlertViewedAt1777528200000 implements MigrationInterface {
  name = 'AddAttendanceAlertViewedAt1777528200000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "student_attendance_alerts"
      ADD COLUMN IF NOT EXISTS "viewedAt" TIMESTAMPTZ NULL
    `);

    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS "IDX_student_attendance_alerts_parent_viewed"
      ON "student_attendance_alerts" ("parentProfileId", "viewedAt")
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      DROP INDEX IF EXISTS "IDX_student_attendance_alerts_parent_viewed"
    `);
    await queryRunner.query(`
      ALTER TABLE "student_attendance_alerts"
      DROP COLUMN IF EXISTS "viewedAt"
    `);
  }
}
