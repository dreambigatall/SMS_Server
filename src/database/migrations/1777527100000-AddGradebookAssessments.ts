import { MigrationInterface, QueryRunner } from 'typeorm';

const gradebookPermissions = [
  {
    key: 'enter_grades',
    description: 'Create assessments and enter grades for assigned classes',
  },
  {
    key: 'view_gradebook',
    description: 'View gradebook assessments and scores',
  },
  {
    key: 'manage_gradebook',
    description: 'Manage gradebook assessments and scores for all classes',
  },
];

export class AddGradebookAssessments1777527100000 implements MigrationInterface {
  name = 'AddGradebookAssessments1777527100000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE "assessments" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "status" varchar(20) NOT NULL DEFAULT 'PENDING',
        "createdAt" timestamptz NOT NULL DEFAULT now(),
        "updatedAt" timestamptz NOT NULL DEFAULT now(),
        "deletedAt" timestamptz,
        "createdById" uuid,
        "updatedById" uuid,
        "schoolId" uuid NOT NULL,
        "sectionId" uuid NOT NULL,
        "subjectId" uuid NOT NULL,
        "academicYearId" uuid NOT NULL,
        "academicTermId" uuid,
        "title" varchar(120) NOT NULL,
        "assessmentType" varchar(20) NOT NULL,
        "assessmentDate" date NOT NULL,
        "maxScore" numeric(8,2) NOT NULL,
        "createdByTeacherId" uuid NOT NULL,
        CONSTRAINT "PK_assessments_id" PRIMARY KEY ("id"),
        CONSTRAINT "FK_assessments_school" FOREIGN KEY ("schoolId") REFERENCES "schools"("id") ON DELETE CASCADE ON UPDATE NO ACTION,
        CONSTRAINT "FK_assessments_section" FOREIGN KEY ("sectionId") REFERENCES "sections"("id") ON DELETE CASCADE ON UPDATE NO ACTION,
        CONSTRAINT "FK_assessments_subject" FOREIGN KEY ("subjectId") REFERENCES "subjects"("id") ON DELETE CASCADE ON UPDATE NO ACTION,
        CONSTRAINT "FK_assessments_year" FOREIGN KEY ("academicYearId") REFERENCES "academic_years"("id") ON DELETE CASCADE ON UPDATE NO ACTION,
        CONSTRAINT "FK_assessments_term" FOREIGN KEY ("academicTermId") REFERENCES "academic_terms"("id") ON DELETE CASCADE ON UPDATE NO ACTION,
        CONSTRAINT "FK_assessments_created_by_teacher" FOREIGN KEY ("createdByTeacherId") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE NO ACTION
      )
    `);
    await queryRunner.query(`
      CREATE INDEX "IDX_assessments_school_year_term"
      ON "assessments" ("schoolId", "academicYearId", "academicTermId")
    `);
    await queryRunner.query(`
      CREATE INDEX "IDX_assessments_section_subject"
      ON "assessments" ("sectionId", "subjectId")
    `);

    await queryRunner.query(`
      CREATE TABLE "assessment_scores" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "status" varchar(20) NOT NULL DEFAULT 'PENDING',
        "createdAt" timestamptz NOT NULL DEFAULT now(),
        "updatedAt" timestamptz NOT NULL DEFAULT now(),
        "deletedAt" timestamptz,
        "createdById" uuid,
        "updatedById" uuid,
        "assessmentId" uuid NOT NULL,
        "studentId" uuid NOT NULL,
        "score" numeric(8,2),
        "note" varchar(255),
        "gradedById" uuid NOT NULL,
        "gradedAt" timestamptz NOT NULL,
        CONSTRAINT "PK_assessment_scores_id" PRIMARY KEY ("id"),
        CONSTRAINT "FK_assessment_scores_assessment" FOREIGN KEY ("assessmentId") REFERENCES "assessments"("id") ON DELETE CASCADE ON UPDATE NO ACTION,
        CONSTRAINT "FK_assessment_scores_student" FOREIGN KEY ("studentId") REFERENCES "students"("id") ON DELETE CASCADE ON UPDATE NO ACTION,
        CONSTRAINT "FK_assessment_scores_graded_by" FOREIGN KEY ("gradedById") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE NO ACTION
      )
    `);
    await queryRunner.query(`
      CREATE UNIQUE INDEX "IDX_assessment_scores_assessment_student"
      ON "assessment_scores" ("assessmentId", "studentId")
    `);
    await queryRunner.query(`
      CREATE INDEX "IDX_assessment_scores_student"
      ON "assessment_scores" ("studentId")
    `);

    await queryRunner.query(`
      CREATE TABLE "assessment_score_audit_logs" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "status" varchar(20) NOT NULL DEFAULT 'PENDING',
        "createdAt" timestamptz NOT NULL DEFAULT now(),
        "updatedAt" timestamptz NOT NULL DEFAULT now(),
        "deletedAt" timestamptz,
        "createdById" uuid,
        "updatedById" uuid,
        "assessmentId" uuid NOT NULL,
        "assessmentScoreId" uuid NOT NULL,
        "studentId" uuid NOT NULL,
        "action" varchar(20) NOT NULL,
        "previousScore" numeric(8,2),
        "newScore" numeric(8,2),
        "previousNote" varchar(255),
        "newNote" varchar(255),
        "changedById" uuid NOT NULL,
        "changedAt" timestamptz NOT NULL,
        CONSTRAINT "PK_assessment_score_audit_logs_id" PRIMARY KEY ("id"),
        CONSTRAINT "FK_assessment_score_audit_assessment" FOREIGN KEY ("assessmentId") REFERENCES "assessments"("id") ON DELETE CASCADE ON UPDATE NO ACTION,
        CONSTRAINT "FK_assessment_score_audit_score" FOREIGN KEY ("assessmentScoreId") REFERENCES "assessment_scores"("id") ON DELETE CASCADE ON UPDATE NO ACTION,
        CONSTRAINT "FK_assessment_score_audit_student" FOREIGN KEY ("studentId") REFERENCES "students"("id") ON DELETE CASCADE ON UPDATE NO ACTION,
        CONSTRAINT "FK_assessment_score_audit_changed_by" FOREIGN KEY ("changedById") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE NO ACTION
      )
    `);
    await queryRunner.query(`
      CREATE INDEX "IDX_assessment_score_audit_assessment"
      ON "assessment_score_audit_logs" ("assessmentId")
    `);
    await queryRunner.query(`
      CREATE INDEX "IDX_assessment_score_audit_student"
      ON "assessment_score_audit_logs" ("studentId")
    `);

    for (const permission of gradebookPermissions) {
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
      JOIN "permissions" p ON p."key" IN ('enter_grades', 'view_gradebook', 'manage_gradebook')
      WHERE r."name" IN ('Super Admin', 'Principal', 'Academic Admin')
      ON CONFLICT ("roleId", "permissionId") DO NOTHING
    `);
    await queryRunner.query(`
      INSERT INTO "role_permissions" ("roleId", "permissionId")
      SELECT r."id", p."id"
      FROM "roles" r
      JOIN "permissions" p ON p."key" IN ('enter_grades', 'view_gradebook')
      WHERE r."name" = 'Teacher'
      ON CONFLICT ("roleId", "permissionId") DO NOTHING
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `DROP TABLE IF EXISTS "assessment_score_audit_logs"`,
    );
    await queryRunner.query(`DROP TABLE IF EXISTS "assessment_scores"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "assessments"`);
    await queryRunner.query(`
      DELETE FROM "role_permissions"
      WHERE "permissionId" IN (
        SELECT "id" FROM "permissions"
        WHERE "key" IN ('enter_grades', 'view_gradebook', 'manage_gradebook')
      )
    `);
    await queryRunner.query(`
      DELETE FROM "permissions"
      WHERE "key" IN ('enter_grades', 'view_gradebook', 'manage_gradebook')
    `);
  }
}
