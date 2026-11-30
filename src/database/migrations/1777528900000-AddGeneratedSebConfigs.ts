import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddGeneratedSebConfigs1777528900000 implements MigrationInterface {
  name = 'AddGeneratedSebConfigs1777528900000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "online_exam_seb_configs"
        ADD COLUMN IF NOT EXISTS "generated" boolean NOT NULL DEFAULT false,
        ADD COLUMN IF NOT EXISTS "configKey" character varying(64),
        ADD COLUMN IF NOT EXISTS "generatorOptions" jsonb
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "online_exam_seb_configs"
        DROP COLUMN IF EXISTS "generatorOptions",
        DROP COLUMN IF EXISTS "configKey",
        DROP COLUMN IF EXISTS "generated"
    `);
  }
}
