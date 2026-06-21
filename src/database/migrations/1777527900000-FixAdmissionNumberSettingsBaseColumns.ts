import { MigrationInterface, QueryRunner } from 'typeorm';

export class FixAdmissionNumberSettingsBaseColumns1777527900000
  implements MigrationInterface
{
  name = 'FixAdmissionNumberSettingsBaseColumns1777527900000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "admission_number_settings"
      ADD COLUMN IF NOT EXISTS "status" varchar(20) NOT NULL DEFAULT 'ACTIVE'
    `);
    await queryRunner.query(`
      ALTER TABLE "admission_number_settings"
      ADD COLUMN IF NOT EXISTS "createdById" uuid
    `);
    await queryRunner.query(`
      ALTER TABLE "admission_number_settings"
      ADD COLUMN IF NOT EXISTS "updatedById" uuid
    `);
    await queryRunner.query(`
      ALTER TABLE "admission_number_settings"
      ALTER COLUMN "createdAt" TYPE TIMESTAMP WITH TIME ZONE
      USING "createdAt" AT TIME ZONE 'UTC'
    `);
    await queryRunner.query(`
      ALTER TABLE "admission_number_settings"
      ALTER COLUMN "updatedAt" TYPE TIMESTAMP WITH TIME ZONE
      USING "updatedAt" AT TIME ZONE 'UTC'
    `);
    await queryRunner.query(`
      ALTER TABLE "admission_number_settings"
      ALTER COLUMN "deletedAt" TYPE TIMESTAMP WITH TIME ZONE
      USING "deletedAt" AT TIME ZONE 'UTC'
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "admission_number_settings"
      DROP COLUMN IF EXISTS "updatedById"
    `);
    await queryRunner.query(`
      ALTER TABLE "admission_number_settings"
      DROP COLUMN IF EXISTS "createdById"
    `);
    await queryRunner.query(`
      ALTER TABLE "admission_number_settings"
      DROP COLUMN IF EXISTS "status"
    `);
  }
}
