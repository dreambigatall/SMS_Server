import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddSafeExamBrowser1777528600000 implements MigrationInterface {
  name = 'AddSafeExamBrowser1777528600000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "online_exams"
        ADD COLUMN IF NOT EXISTS "sebRequired" boolean NOT NULL DEFAULT false,
        ADD COLUMN IF NOT EXISTS "sebConfigKeys" text[] NOT NULL DEFAULT '{}',
        ADD COLUMN IF NOT EXISTS "sebBrowserExamKeys" text[] NOT NULL DEFAULT '{}'
    `);
    await queryRunner.query(`
      ALTER TABLE "exam_attempts"
        ADD COLUMN IF NOT EXISTS "startedInSeb" boolean NOT NULL DEFAULT false
    `);
    await queryRunner.query(`
      CREATE TABLE "online_exam_seb_configs" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "examId" uuid NOT NULL,
        "fileName" character varying(200) NOT NULL,
        "content" bytea NOT NULL,
        "sizeBytes" integer NOT NULL,
        "sha256" character varying(64) NOT NULL,
        "uploadedById" uuid,
        "updatedAt" timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT "PK_online_exam_seb_configs_id" PRIMARY KEY ("id"),
        CONSTRAINT "FK_online_exam_seb_configs_exam" FOREIGN KEY ("examId") REFERENCES "online_exams"("id") ON DELETE CASCADE
      )
    `);
    await queryRunner.query(
      `CREATE UNIQUE INDEX "UQ_online_exam_seb_configs_exam" ON "online_exam_seb_configs" ("examId")`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS "online_exam_seb_configs"`);
    await queryRunner.query(
      `ALTER TABLE "exam_attempts" DROP COLUMN IF EXISTS "startedInSeb"`,
    );
    await queryRunner.query(`
      ALTER TABLE "online_exams"
        DROP COLUMN IF EXISTS "sebBrowserExamKeys",
        DROP COLUMN IF EXISTS "sebConfigKeys",
        DROP COLUMN IF EXISTS "sebRequired"
    `);
  }
}
