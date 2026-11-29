import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddQuestionBank1777528800000 implements MigrationInterface {
  name = 'AddQuestionBank1777528800000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE "question_bank_items" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "status" character varying(20) NOT NULL DEFAULT 'PENDING',
        "createdAt" timestamptz NOT NULL DEFAULT now(),
        "updatedAt" timestamptz NOT NULL DEFAULT now(),
        "createdById" uuid,
        "updatedById" uuid,
        "deletedAt" timestamptz,
        "schoolId" uuid NOT NULL,
        "subjectId" uuid NOT NULL,
        "classLevelId" uuid,
        "type" character varying(30) NOT NULL,
        "prompt" text NOT NULL,
        "options" jsonb NOT NULL DEFAULT '[]'::jsonb,
        "answerKey" jsonb NOT NULL DEFAULT '{}'::jsonb,
        "points" numeric(6,2) NOT NULL,
        "explanation" text,
        "difficulty" character varying(10),
        "tags" text[] NOT NULL DEFAULT '{}',
        "contentHash" character varying(64) NOT NULL,
        "usageCount" integer NOT NULL DEFAULT 0,
        "lastUsedAt" timestamptz,
        "createdByUserId" uuid NOT NULL,
        CONSTRAINT "PK_question_bank_items_id" PRIMARY KEY ("id"),
        CONSTRAINT "FK_question_bank_items_school" FOREIGN KEY ("schoolId") REFERENCES "schools"("id") ON DELETE CASCADE,
        CONSTRAINT "FK_question_bank_items_subject" FOREIGN KEY ("subjectId") REFERENCES "subjects"("id") ON DELETE CASCADE,
        CONSTRAINT "FK_question_bank_items_class_level" FOREIGN KEY ("classLevelId") REFERENCES "class_levels"("id") ON DELETE SET NULL,
        CONSTRAINT "FK_question_bank_items_created_by" FOREIGN KEY ("createdByUserId") REFERENCES "users"("id") ON DELETE RESTRICT
      )
    `);
    await queryRunner.query(
      `CREATE INDEX "IDX_question_bank_items_school_subject" ON "question_bank_items" ("schoolId", "subjectId")`,
    );
    // The same question can't be saved twice for a subject.
    await queryRunner.query(`
      CREATE UNIQUE INDEX "UQ_question_bank_items_content"
      ON "question_bank_items" ("schoolId", "subjectId", "contentHash")
      WHERE "deletedAt" IS NULL
    `);
    await queryRunner.query(
      `CREATE INDEX "IDX_question_bank_items_tags" ON "question_bank_items" USING GIN ("tags")`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS "question_bank_items"`);
  }
}
