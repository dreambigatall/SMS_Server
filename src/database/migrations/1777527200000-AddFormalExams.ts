import { MigrationInterface, QueryRunner } from 'typeorm';

const examPermissions = [
  {
    key: 'manage_exams',
    description: 'Create and manage formal exam periods for the school',
  },
  {
    key: 'enter_exam_scores',
    description: 'Enter official exam scores for assigned subject sections',
  },
  {
    key: 'view_exam_scores',
    description: 'View official exam scores',
  },
];

export class AddFormalExams1777527200000 implements MigrationInterface {
  name = 'AddFormalExams1777527200000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE "exam_periods" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "status" varchar(20) NOT NULL DEFAULT 'PENDING',
        "createdAt" timestamptz NOT NULL DEFAULT now(),
        "updatedAt" timestamptz NOT NULL DEFAULT now(),
        "deletedAt" timestamptz,
        "createdById" uuid,
        "updatedById" uuid,
        "schoolId" uuid NOT NULL,
        "academicYearId" uuid NOT NULL,
        "academicTermId" uuid,
        "name" varchar(120) NOT NULL,
        "startDate" date NOT NULL,
        "endDate" date NOT NULL,
        "maxScore" numeric(8,2) NOT NULL,
        "examStatus" varchar(20) NOT NULL DEFAULT 'DRAFT',
        "createdByUserId" uuid NOT NULL,
        CONSTRAINT "PK_exam_periods_id" PRIMARY KEY ("id"),
        CONSTRAINT "UQ_exam_periods_school_year_name" UNIQUE ("schoolId", "academicYearId", "name"),
        CONSTRAINT "FK_exam_periods_school" FOREIGN KEY ("schoolId") REFERENCES "schools"("id") ON DELETE CASCADE ON UPDATE NO ACTION,
        CONSTRAINT "FK_exam_periods_year" FOREIGN KEY ("academicYearId") REFERENCES "academic_years"("id") ON DELETE CASCADE ON UPDATE NO ACTION,
        CONSTRAINT "FK_exam_periods_term" FOREIGN KEY ("academicTermId") REFERENCES "academic_terms"("id") ON DELETE CASCADE ON UPDATE NO ACTION,
        CONSTRAINT "FK_exam_periods_created_by" FOREIGN KEY ("createdByUserId") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE NO ACTION
      )
    `);
    await queryRunner.query(`
      CREATE INDEX "IDX_exam_periods_school_year_term"
      ON "exam_periods" ("schoolId", "academicYearId", "academicTermId")
    `);

    await queryRunner.query(`
      CREATE TABLE "exam_period_sections" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "status" varchar(20) NOT NULL DEFAULT 'PENDING',
        "createdAt" timestamptz NOT NULL DEFAULT now(),
        "updatedAt" timestamptz NOT NULL DEFAULT now(),
        "deletedAt" timestamptz,
        "createdById" uuid,
        "updatedById" uuid,
        "examPeriodId" uuid NOT NULL,
        "sectionId" uuid NOT NULL,
        CONSTRAINT "PK_exam_period_sections_id" PRIMARY KEY ("id"),
        CONSTRAINT "FK_exam_period_sections_period" FOREIGN KEY ("examPeriodId") REFERENCES "exam_periods"("id") ON DELETE CASCADE ON UPDATE NO ACTION,
        CONSTRAINT "FK_exam_period_sections_section" FOREIGN KEY ("sectionId") REFERENCES "sections"("id") ON DELETE CASCADE ON UPDATE NO ACTION
      )
    `);
    await queryRunner.query(`
      CREATE UNIQUE INDEX "IDX_exam_period_sections_period_section"
      ON "exam_period_sections" ("examPeriodId", "sectionId")
    `);
    await queryRunner.query(`
      CREATE INDEX "IDX_exam_period_sections_section"
      ON "exam_period_sections" ("sectionId")
    `);

    await queryRunner.query(`
      CREATE TABLE "exam_scores" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "status" varchar(20) NOT NULL DEFAULT 'PENDING',
        "createdAt" timestamptz NOT NULL DEFAULT now(),
        "updatedAt" timestamptz NOT NULL DEFAULT now(),
        "deletedAt" timestamptz,
        "createdById" uuid,
        "updatedById" uuid,
        "examPeriodId" uuid NOT NULL,
        "sectionId" uuid NOT NULL,
        "subjectId" uuid NOT NULL,
        "academicYearId" uuid NOT NULL,
        "academicTermId" uuid,
        "studentId" uuid NOT NULL,
        "score" numeric(8,2),
        "note" varchar(255),
        "gradedById" uuid NOT NULL,
        "gradedAt" timestamptz NOT NULL,
        CONSTRAINT "PK_exam_scores_id" PRIMARY KEY ("id"),
        CONSTRAINT "FK_exam_scores_period" FOREIGN KEY ("examPeriodId") REFERENCES "exam_periods"("id") ON DELETE CASCADE ON UPDATE NO ACTION,
        CONSTRAINT "FK_exam_scores_section" FOREIGN KEY ("sectionId") REFERENCES "sections"("id") ON DELETE CASCADE ON UPDATE NO ACTION,
        CONSTRAINT "FK_exam_scores_subject" FOREIGN KEY ("subjectId") REFERENCES "subjects"("id") ON DELETE CASCADE ON UPDATE NO ACTION,
        CONSTRAINT "FK_exam_scores_year" FOREIGN KEY ("academicYearId") REFERENCES "academic_years"("id") ON DELETE CASCADE ON UPDATE NO ACTION,
        CONSTRAINT "FK_exam_scores_term" FOREIGN KEY ("academicTermId") REFERENCES "academic_terms"("id") ON DELETE CASCADE ON UPDATE NO ACTION,
        CONSTRAINT "FK_exam_scores_student" FOREIGN KEY ("studentId") REFERENCES "students"("id") ON DELETE CASCADE ON UPDATE NO ACTION,
        CONSTRAINT "FK_exam_scores_graded_by" FOREIGN KEY ("gradedById") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE NO ACTION
      )
    `);
    await queryRunner.query(`
      CREATE UNIQUE INDEX "IDX_exam_scores_period_section_subject_student"
      ON "exam_scores" ("examPeriodId", "sectionId", "subjectId", "studentId")
    `);
    await queryRunner.query(`
      CREATE INDEX "IDX_exam_scores_student"
      ON "exam_scores" ("studentId")
    `);

    await queryRunner.query(`
      CREATE TABLE "exam_score_audit_logs" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "status" varchar(20) NOT NULL DEFAULT 'PENDING',
        "createdAt" timestamptz NOT NULL DEFAULT now(),
        "updatedAt" timestamptz NOT NULL DEFAULT now(),
        "deletedAt" timestamptz,
        "createdById" uuid,
        "updatedById" uuid,
        "examPeriodId" uuid NOT NULL,
        "examScoreId" uuid NOT NULL,
        "studentId" uuid NOT NULL,
        "action" varchar(20) NOT NULL,
        "previousScore" numeric(8,2),
        "newScore" numeric(8,2),
        "previousNote" varchar(255),
        "newNote" varchar(255),
        "changedById" uuid NOT NULL,
        "changedAt" timestamptz NOT NULL,
        CONSTRAINT "PK_exam_score_audit_logs_id" PRIMARY KEY ("id"),
        CONSTRAINT "FK_exam_score_audit_period" FOREIGN KEY ("examPeriodId") REFERENCES "exam_periods"("id") ON DELETE CASCADE ON UPDATE NO ACTION,
        CONSTRAINT "FK_exam_score_audit_score" FOREIGN KEY ("examScoreId") REFERENCES "exam_scores"("id") ON DELETE CASCADE ON UPDATE NO ACTION,
        CONSTRAINT "FK_exam_score_audit_student" FOREIGN KEY ("studentId") REFERENCES "students"("id") ON DELETE CASCADE ON UPDATE NO ACTION,
        CONSTRAINT "FK_exam_score_audit_changed_by" FOREIGN KEY ("changedById") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE NO ACTION
      )
    `);
    await queryRunner.query(`
      CREATE INDEX "IDX_exam_score_audit_period"
      ON "exam_score_audit_logs" ("examPeriodId")
    `);
    await queryRunner.query(`
      CREATE INDEX "IDX_exam_score_audit_student"
      ON "exam_score_audit_logs" ("studentId")
    `);

    for (const permission of examPermissions) {
      await queryRunner.query(
        `
          INSERT INTO "permissions" ("id", "status", "createdAt", "updatedAt", "key", "description")
          VALUES (uuid_generate_v4(), 'ACTIVE', now(), now(), $1, $2)
          ON CONFLICT ("key") DO UPDATE SET
            "description" = EXCLUDED."description",
            "status" = 'ACTIVE',
            "updatedAt" = now()
        `,
        [permission.key, permission.description],
      );
    }

    await queryRunner.query(`
      INSERT INTO "role_permissions" ("roleId", "permissionId")
      SELECT r."id", p."id"
      FROM "roles" r
      JOIN "permissions" p ON p."key" IN ('manage_exams', 'enter_exam_scores', 'view_exam_scores')
      WHERE r."name" IN ('Super Admin', 'Principal', 'Academic Admin')
      ON CONFLICT ("roleId", "permissionId") DO NOTHING
    `);
    await queryRunner.query(`
      INSERT INTO "role_permissions" ("roleId", "permissionId")
      SELECT r."id", p."id"
      FROM "roles" r
      JOIN "permissions" p ON p."key" IN ('enter_exam_scores', 'view_exam_scores')
      WHERE r."name" = 'Teacher'
      ON CONFLICT ("roleId", "permissionId") DO NOTHING
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS "exam_score_audit_logs"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "exam_scores"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "exam_period_sections"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "exam_periods"`);
    await queryRunner.query(`
      DELETE FROM "role_permissions"
      WHERE "permissionId" IN (
        SELECT "id" FROM "permissions"
        WHERE "key" IN ('manage_exams', 'enter_exam_scores', 'view_exam_scores')
      )
    `);
    await queryRunner.query(`
      DELETE FROM "permissions"
      WHERE "key" IN ('manage_exams', 'enter_exam_scores', 'view_exam_scores')
    `);
  }
}
