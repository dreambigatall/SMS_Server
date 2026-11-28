import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddUserTokenVersion1777527500000 implements MigrationInterface {
  name = 'AddUserTokenVersion1777527500000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "users"
      ADD COLUMN IF NOT EXISTS "tokenVersion" integer NOT NULL DEFAULT 1
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "users"
      DROP COLUMN IF EXISTS "tokenVersion"
    `);
  }
}
