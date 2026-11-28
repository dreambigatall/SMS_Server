import { MigrationInterface, QueryRunner } from 'typeorm';

const permissions: Array<[string, string]> = [
  ['manage_online_exams', 'Create and manage every online exam in the school'],
  [
    'author_online_exams',
    'Create online exams for your assigned subject sections',
  ],
  ['take_online_exams', 'Take online exams assigned to your class'],
];

const grants: Array<[string, string[]]> = [
  ['manage_online_exams', ['Super Admin', 'Principal', 'Academic Admin']],
  ['author_online_exams', ['Teacher']],
  ['take_online_exams', ['Student']],
];

const baseColumns = `
  "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
  "status" character varying(20) NOT NULL DEFAULT 'PENDING',
  "createdAt" timestamptz NOT NULL DEFAULT now(),
  "updatedAt" timestamptz NOT NULL DEFAULT now(),
  "createdById" uuid,
  "updatedById" uuid,
  "deletedAt" timestamptz,
`;

export class AddOnlineExams1777528500000 implements MigrationInterface {
  name = 'AddOnlineExams1777528500000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE "online_exams" (
        ${baseColumns}
        "schoolId" uuid NOT NULL,
        "subjectId" uuid NOT NULL,
        "academicYearId" uuid NOT NULL,
        "academicTermId" uuid,
        "title" character varying(160) NOT NULL,
        "instructions" text,
        "opensAt" timestamptz NOT NULL,
        "closesAt" timestamptz NOT NULL,
        "durationMinutes" integer NOT NULL,
        "maxAttempts" integer NOT NULL DEFAULT 1,
        "shuffleQuestions" boolean NOT NULL DEFAULT false,
        "shuffleOptions" boolean NOT NULL DEFAULT false,
        "resultsVisibility" character varying(20) NOT NULL DEFAULT 'AFTER_CLOSE',
        "examStatus" character varying(20) NOT NULL DEFAULT 'DRAFT',
        "totalPoints" numeric(8,2) NOT NULL DEFAULT 0,
        "publishedAt" timestamptz,
        "createdByUserId" uuid NOT NULL,
        CONSTRAINT "PK_online_exams_id" PRIMARY KEY ("id"),
        CONSTRAINT "CHK_online_exams_window" CHECK ("closesAt" > "opensAt"),
        CONSTRAINT "FK_online_exams_school" FOREIGN KEY ("schoolId") REFERENCES "schools"("id") ON DELETE CASCADE,
        CONSTRAINT "FK_online_exams_subject" FOREIGN KEY ("subjectId") REFERENCES "subjects"("id") ON DELETE CASCADE,
        CONSTRAINT "FK_online_exams_academic_year" FOREIGN KEY ("academicYearId") REFERENCES "academic_years"("id") ON DELETE CASCADE,
        CONSTRAINT "FK_online_exams_academic_term" FOREIGN KEY ("academicTermId") REFERENCES "academic_terms"("id") ON DELETE SET NULL,
        CONSTRAINT "FK_online_exams_created_by" FOREIGN KEY ("createdByUserId") REFERENCES "users"("id") ON DELETE RESTRICT
      )
    `);
    await queryRunner.query(
      `CREATE INDEX "IDX_online_exams_school_year" ON "online_exams" ("schoolId", "academicYearId")`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_online_exams_subject" ON "online_exams" ("subjectId")`,
    );

    await queryRunner.query(`
      CREATE TABLE "online_exam_sections" (
        ${baseColumns}
        "examId" uuid NOT NULL,
        "sectionId" uuid NOT NULL,
        CONSTRAINT "PK_online_exam_sections_id" PRIMARY KEY ("id"),
        CONSTRAINT "FK_online_exam_sections_exam" FOREIGN KEY ("examId") REFERENCES "online_exams"("id") ON DELETE CASCADE,
        CONSTRAINT "FK_online_exam_sections_section" FOREIGN KEY ("sectionId") REFERENCES "sections"("id") ON DELETE CASCADE
      )
    `);
    await queryRunner.query(
      `CREATE UNIQUE INDEX "IDX_online_exam_sections_exam_section" ON "online_exam_sections" ("examId", "sectionId")`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_online_exam_sections_section" ON "online_exam_sections" ("sectionId")`,
    );

    await queryRunner.query(`
      CREATE TABLE "online_exam_questions" (
        ${baseColumns}
        "examId" uuid NOT NULL,
        "position" integer NOT NULL,
        "type" character varying(30) NOT NULL,
        "prompt" text NOT NULL,
        "options" jsonb NOT NULL DEFAULT '[]'::jsonb,
        "answerKey" jsonb NOT NULL DEFAULT '{}'::jsonb,
        "points" numeric(6,2) NOT NULL,
        "explanation" text,
        CONSTRAINT "PK_online_exam_questions_id" PRIMARY KEY ("id"),
        CONSTRAINT "FK_online_exam_questions_exam" FOREIGN KEY ("examId") REFERENCES "online_exams"("id") ON DELETE CASCADE
      )
    `);
    await queryRunner.query(
      `CREATE INDEX "IDX_online_exam_questions_exam_position" ON "online_exam_questions" ("examId", "position")`,
    );

    await queryRunner.query(`
      CREATE TABLE "exam_attempts" (
        ${baseColumns}
        "schoolId" uuid NOT NULL,
        "examId" uuid NOT NULL,
        "studentId" uuid NOT NULL,
        "userId" uuid NOT NULL,
        "attemptNumber" integer NOT NULL,
        "attemptStatus" character varying(20) NOT NULL DEFAULT 'IN_PROGRESS',
        "startedAt" timestamptz NOT NULL,
        "deadlineAt" timestamptz NOT NULL,
        "submittedAt" timestamptz,
        "shuffleSeed" integer NOT NULL,
        "score" numeric(8,2),
        "maxScore" numeric(8,2) NOT NULL,
        "gradingStatus" character varying(20) NOT NULL DEFAULT 'PENDING',
        "ipAddress" character varying(64),
        "userAgent" character varying(255),
        CONSTRAINT "PK_exam_attempts_id" PRIMARY KEY ("id"),
        CONSTRAINT "FK_exam_attempts_school" FOREIGN KEY ("schoolId") REFERENCES "schools"("id") ON DELETE CASCADE,
        CONSTRAINT "FK_exam_attempts_exam" FOREIGN KEY ("examId") REFERENCES "online_exams"("id") ON DELETE CASCADE,
        CONSTRAINT "FK_exam_attempts_student" FOREIGN KEY ("studentId") REFERENCES "students"("id") ON DELETE CASCADE,
        CONSTRAINT "FK_exam_attempts_user" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE
      )
    `);
    await queryRunner.query(`
      CREATE UNIQUE INDEX "IDX_exam_attempts_exam_student_number"
      ON "exam_attempts" ("examId", "studentId", "attemptNumber")
      WHERE "deletedAt" IS NULL
    `);
    // Guarantees a student never has two running attempts of one exam.
    await queryRunner.query(`
      CREATE UNIQUE INDEX "IDX_exam_attempts_one_in_progress"
      ON "exam_attempts" ("examId", "studentId")
      WHERE "attemptStatus" = 'IN_PROGRESS' AND "deletedAt" IS NULL
    `);
    await queryRunner.query(
      `CREATE INDEX "IDX_exam_attempts_status_deadline" ON "exam_attempts" ("attemptStatus", "deadlineAt")`,
    );

    await queryRunner.query(`
      CREATE TABLE "exam_attempt_answers" (
        ${baseColumns}
        "attemptId" uuid NOT NULL,
        "questionId" uuid NOT NULL,
        "answer" jsonb NOT NULL,
        "savedAt" timestamptz NOT NULL,
        "isCorrect" boolean,
        "awardedPoints" numeric(6,2),
        "gradedById" uuid,
        "gradedAt" timestamptz,
        "feedback" character varying(1000),
        CONSTRAINT "PK_exam_attempt_answers_id" PRIMARY KEY ("id"),
        CONSTRAINT "FK_exam_attempt_answers_attempt" FOREIGN KEY ("attemptId") REFERENCES "exam_attempts"("id") ON DELETE CASCADE,
        CONSTRAINT "FK_exam_attempt_answers_question" FOREIGN KEY ("questionId") REFERENCES "online_exam_questions"("id") ON DELETE CASCADE
      )
    `);
    await queryRunner.query(
      `CREATE UNIQUE INDEX "IDX_exam_attempt_answers_attempt_question" ON "exam_attempt_answers" ("attemptId", "questionId")`,
    );

    await queryRunner.query(`
      CREATE TABLE "exam_attempt_events" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "attemptId" uuid NOT NULL,
        "type" character varying(40) NOT NULL,
        "details" jsonb,
        "ipAddress" character varying(64),
        "actorUserId" uuid,
        "createdAt" timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT "PK_exam_attempt_events_id" PRIMARY KEY ("id"),
        CONSTRAINT "FK_exam_attempt_events_attempt" FOREIGN KEY ("attemptId") REFERENCES "exam_attempts"("id") ON DELETE CASCADE
      )
    `);
    await queryRunner.query(
      `CREATE INDEX "IDX_exam_attempt_events_attempt" ON "exam_attempt_events" ("attemptId", "createdAt")`,
    );

    for (const [key, description] of permissions) {
      await queryRunner.query(
        `
          INSERT INTO "permissions" ("id", "status", "createdAt", "updatedAt", "key", "description")
          VALUES (uuid_generate_v4(), 'ACTIVE', now(), now(), $1, $2)
          ON CONFLICT ("key") DO UPDATE SET
            "description" = EXCLUDED."description",
            "status" = 'ACTIVE',
            "updatedAt" = now()
        `,
        [key, description],
      );
    }
    for (const [key, roleNames] of grants) {
      await queryRunner.query(
        `
          INSERT INTO "role_permissions" ("roleId", "permissionId")
          SELECT r."id", p."id"
          FROM "roles" r
          JOIN "permissions" p ON p."key" = $1
          WHERE r."name" = ANY($2) AND r."deletedAt" IS NULL
          ON CONFLICT ("roleId", "permissionId") DO NOTHING
        `,
        [key, roleNames],
      );
    }
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    const keys = permissions.map(([key]) => key);
    await queryRunner.query(
      `
        DELETE FROM "role_permissions"
        WHERE "permissionId" IN (SELECT "id" FROM "permissions" WHERE "key" = ANY($1))
      `,
      [keys],
    );
    await queryRunner.query(`DELETE FROM "permissions" WHERE "key" = ANY($1)`, [
      keys,
    ]);
    await queryRunner.query(`DROP TABLE IF EXISTS "exam_attempt_events"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "exam_attempt_answers"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "exam_attempts"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "online_exam_questions"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "online_exam_sections"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "online_exams"`);
  }
}
