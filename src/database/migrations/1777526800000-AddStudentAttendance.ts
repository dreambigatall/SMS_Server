import { MigrationInterface, QueryRunner } from 'typeorm';

const attendancePermissions = [
  {
    key: 'take_attendance',
    description: 'Take attendance for assigned sections',
  },
  {
    key: 'view_attendance',
    description: 'View attendance records and attendance sheets',
  },
  {
    key: 'manage_attendance',
    description: 'Manage attendance for all sections and staff',
  },
];

export class AddStudentAttendance1777526800000 implements MigrationInterface {
  name = 'AddStudentAttendance1777526800000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE "student_attendance_sessions" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "status" varchar(20) NOT NULL DEFAULT 'PENDING',
        "createdAt" timestamptz NOT NULL DEFAULT now(),
        "updatedAt" timestamptz NOT NULL DEFAULT now(),
        "deletedAt" timestamptz,
        "createdById" uuid,
        "updatedById" uuid,
        "schoolId" uuid NOT NULL,
        "sectionId" uuid NOT NULL,
        "academicYearId" uuid NOT NULL,
        "academicTermId" uuid,
        "attendanceDate" date NOT NULL,
        "takenById" uuid NOT NULL,
        "submittedAt" timestamptz,
        CONSTRAINT "PK_student_attendance_sessions_id" PRIMARY KEY ("id"),
        CONSTRAINT "FK_student_attendance_sessions_school" FOREIGN KEY ("schoolId") REFERENCES "schools"("id") ON DELETE CASCADE ON UPDATE NO ACTION,
        CONSTRAINT "FK_student_attendance_sessions_section" FOREIGN KEY ("sectionId") REFERENCES "sections"("id") ON DELETE CASCADE ON UPDATE NO ACTION,
        CONSTRAINT "FK_student_attendance_sessions_year" FOREIGN KEY ("academicYearId") REFERENCES "academic_years"("id") ON DELETE CASCADE ON UPDATE NO ACTION,
        CONSTRAINT "FK_student_attendance_sessions_term" FOREIGN KEY ("academicTermId") REFERENCES "academic_terms"("id") ON DELETE CASCADE ON UPDATE NO ACTION,
        CONSTRAINT "FK_student_attendance_sessions_taken_by" FOREIGN KEY ("takenById") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE NO ACTION
      )
    `);

    await queryRunner.query(`
      CREATE UNIQUE INDEX "UQ_student_attendance_session_day_no_term"
      ON "student_attendance_sessions" ("schoolId", "sectionId", "academicYearId", "attendanceDate")
      WHERE "academicTermId" IS NULL AND "deletedAt" IS NULL
    `);
    await queryRunner.query(`
      CREATE UNIQUE INDEX "UQ_student_attendance_session_day_term"
      ON "student_attendance_sessions" ("schoolId", "sectionId", "academicYearId", "academicTermId", "attendanceDate")
      WHERE "academicTermId" IS NOT NULL AND "deletedAt" IS NULL
    `);
    await queryRunner.query(`
      CREATE INDEX "IDX_student_attendance_sessions_school_date"
      ON "student_attendance_sessions" ("schoolId", "attendanceDate")
    `);
    await queryRunner.query(`
      CREATE INDEX "IDX_student_attendance_sessions_section_year"
      ON "student_attendance_sessions" ("sectionId", "academicYearId")
    `);

    await queryRunner.query(`
      CREATE TABLE "student_attendance_records" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "status" varchar(20) NOT NULL DEFAULT 'PENDING',
        "createdAt" timestamptz NOT NULL DEFAULT now(),
        "updatedAt" timestamptz NOT NULL DEFAULT now(),
        "deletedAt" timestamptz,
        "createdById" uuid,
        "updatedById" uuid,
        "sessionId" uuid NOT NULL,
        "studentId" uuid NOT NULL,
        "attendanceStatus" varchar(20) NOT NULL,
        "note" varchar(255),
        "markedById" uuid NOT NULL,
        "markedAt" timestamptz NOT NULL,
        CONSTRAINT "PK_student_attendance_records_id" PRIMARY KEY ("id"),
        CONSTRAINT "FK_student_attendance_records_session" FOREIGN KEY ("sessionId") REFERENCES "student_attendance_sessions"("id") ON DELETE CASCADE ON UPDATE NO ACTION,
        CONSTRAINT "FK_student_attendance_records_student" FOREIGN KEY ("studentId") REFERENCES "students"("id") ON DELETE CASCADE ON UPDATE NO ACTION,
        CONSTRAINT "FK_student_attendance_records_marked_by" FOREIGN KEY ("markedById") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE NO ACTION
      )
    `);
    await queryRunner.query(`
      CREATE UNIQUE INDEX "IDX_student_attendance_records_session_student"
      ON "student_attendance_records" ("sessionId", "studentId")
    `);
    await queryRunner.query(`
      CREATE INDEX "IDX_student_attendance_records_student"
      ON "student_attendance_records" ("studentId")
    `);

    await queryRunner.query(`
      CREATE TABLE "student_attendance_alerts" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "status" varchar(20) NOT NULL DEFAULT 'PENDING',
        "createdAt" timestamptz NOT NULL DEFAULT now(),
        "updatedAt" timestamptz NOT NULL DEFAULT now(),
        "deletedAt" timestamptz,
        "createdById" uuid,
        "updatedById" uuid,
        "attendanceRecordId" uuid NOT NULL,
        "studentId" uuid NOT NULL,
        "parentProfileId" uuid NOT NULL,
        "alertStatus" varchar(20) NOT NULL DEFAULT 'PENDING',
        "sentAt" timestamptz,
        "failureReason" varchar(255),
        CONSTRAINT "PK_student_attendance_alerts_id" PRIMARY KEY ("id"),
        CONSTRAINT "FK_student_attendance_alerts_record" FOREIGN KEY ("attendanceRecordId") REFERENCES "student_attendance_records"("id") ON DELETE CASCADE ON UPDATE NO ACTION,
        CONSTRAINT "FK_student_attendance_alerts_student" FOREIGN KEY ("studentId") REFERENCES "students"("id") ON DELETE CASCADE ON UPDATE NO ACTION,
        CONSTRAINT "FK_student_attendance_alerts_parent" FOREIGN KEY ("parentProfileId") REFERENCES "parent_profiles"("id") ON DELETE CASCADE ON UPDATE NO ACTION
      )
    `);
    await queryRunner.query(`
      CREATE UNIQUE INDEX "IDX_student_attendance_alerts_record_parent"
      ON "student_attendance_alerts" ("attendanceRecordId", "parentProfileId")
    `);

    for (const permission of attendancePermissions) {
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
      JOIN "permissions" p ON p."key" IN ('take_attendance', 'view_attendance', 'manage_attendance')
      WHERE r."name" IN ('Principal', 'Academic Admin')
      ON CONFLICT ("roleId", "permissionId") DO NOTHING
    `);
    await queryRunner.query(`
      INSERT INTO "role_permissions" ("roleId", "permissionId")
      SELECT r."id", p."id"
      FROM "roles" r
      JOIN "permissions" p ON p."key" IN ('take_attendance', 'view_attendance')
      WHERE r."name" IN ('Teacher', 'Homeroom Teacher')
      ON CONFLICT ("roleId", "permissionId") DO NOTHING
    `);
    await queryRunner.query(`
      INSERT INTO "role_permissions" ("roleId", "permissionId")
      SELECT r."id", p."id"
      FROM "roles" r
      JOIN "permissions" p ON p."key" = 'view_attendance'
      WHERE r."name" = 'Registrar'
      ON CONFLICT ("roleId", "permissionId") DO NOTHING
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS "student_attendance_alerts"`);
    await queryRunner.query(
      `DROP TABLE IF EXISTS "student_attendance_records"`,
    );
    await queryRunner.query(
      `DROP TABLE IF EXISTS "student_attendance_sessions"`,
    );
    await queryRunner.query(`
      DELETE FROM "role_permissions"
      WHERE "permissionId" IN (
        SELECT "id" FROM "permissions"
        WHERE "key" IN ('take_attendance', 'view_attendance', 'manage_attendance')
      )
    `);
    await queryRunner.query(`
      DELETE FROM "permissions"
      WHERE "key" IN ('take_attendance', 'view_attendance', 'manage_attendance')
    `);
  }
}
