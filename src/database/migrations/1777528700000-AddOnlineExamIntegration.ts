import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddOnlineExamIntegration1777528700000 implements MigrationInterface {
  name = 'AddOnlineExamIntegration1777528700000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE "online_exam_accommodations" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "examId" uuid NOT NULL,
        "studentId" uuid NOT NULL,
        "extraMinutes" integer NOT NULL,
        "note" character varying(255),
        "updatedById" uuid,
        "createdAt" timestamptz NOT NULL DEFAULT now(),
        "updatedAt" timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT "PK_online_exam_accommodations_id" PRIMARY KEY ("id"),
        CONSTRAINT "CHK_online_exam_accommodations_minutes" CHECK ("extraMinutes" BETWEEN 1 AND 600),
        CONSTRAINT "FK_online_exam_accommodations_exam" FOREIGN KEY ("examId") REFERENCES "online_exams"("id") ON DELETE CASCADE,
        CONSTRAINT "FK_online_exam_accommodations_student" FOREIGN KEY ("studentId") REFERENCES "students"("id") ON DELETE CASCADE
      )
    `);
    await queryRunner.query(
      `CREATE UNIQUE INDEX "UQ_online_exam_accommodations_exam_student" ON "online_exam_accommodations" ("examId", "studentId")`,
    );

    await queryRunner.query(`
      CREATE TABLE "online_exam_score_links" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "examId" uuid NOT NULL,
        "sectionId" uuid NOT NULL,
        "targetType" character varying(20) NOT NULL,
        "assessmentId" uuid,
        "examPeriodId" uuid,
        "attemptPolicy" character varying(10) NOT NULL,
        "pushedCount" integer NOT NULL DEFAULT 0,
        "skippedCount" integer NOT NULL DEFAULT 0,
        "pushedById" uuid NOT NULL,
        "pushedAt" timestamptz NOT NULL,
        "createdAt" timestamptz NOT NULL DEFAULT now(),
        "updatedAt" timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT "PK_online_exam_score_links_id" PRIMARY KEY ("id"),
        CONSTRAINT "FK_online_exam_score_links_exam" FOREIGN KEY ("examId") REFERENCES "online_exams"("id") ON DELETE CASCADE,
        CONSTRAINT "FK_online_exam_score_links_assessment" FOREIGN KEY ("assessmentId") REFERENCES "assessments"("id") ON DELETE SET NULL,
        CONSTRAINT "FK_online_exam_score_links_exam_period" FOREIGN KEY ("examPeriodId") REFERENCES "exam_periods"("id") ON DELETE CASCADE
      )
    `);
    await queryRunner.query(
      `CREATE INDEX "IDX_online_exam_score_links_exam" ON "online_exam_score_links" ("examId")`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS "online_exam_score_links"`);
    await queryRunner.query(
      `DROP TABLE IF EXISTS "online_exam_accommodations"`,
    );
  }
}
