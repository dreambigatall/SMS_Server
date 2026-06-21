import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddStudentAttendanceAuditLogs1777527000000 implements MigrationInterface {
  name = 'AddStudentAttendanceAuditLogs1777527000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE "student_attendance_audit_logs" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "status" varchar(20) NOT NULL DEFAULT 'PENDING',
        "createdAt" timestamptz NOT NULL DEFAULT now(),
        "updatedAt" timestamptz NOT NULL DEFAULT now(),
        "deletedAt" timestamptz,
        "createdById" uuid,
        "updatedById" uuid,
        "schoolId" uuid NOT NULL,
        "sessionId" uuid NOT NULL,
        "attendanceRecordId" uuid NOT NULL,
        "studentId" uuid NOT NULL,
        "action" varchar(20) NOT NULL,
        "previousStatus" varchar(20),
        "newStatus" varchar(20) NOT NULL,
        "previousNote" varchar(255),
        "newNote" varchar(255),
        "changedById" uuid NOT NULL,
        "changedAt" timestamptz NOT NULL,
        CONSTRAINT "PK_student_attendance_audit_logs_id" PRIMARY KEY ("id"),
        CONSTRAINT "FK_student_attendance_audit_school" FOREIGN KEY ("schoolId") REFERENCES "schools"("id") ON DELETE CASCADE ON UPDATE NO ACTION,
        CONSTRAINT "FK_student_attendance_audit_session" FOREIGN KEY ("sessionId") REFERENCES "student_attendance_sessions"("id") ON DELETE CASCADE ON UPDATE NO ACTION,
        CONSTRAINT "FK_student_attendance_audit_record" FOREIGN KEY ("attendanceRecordId") REFERENCES "student_attendance_records"("id") ON DELETE CASCADE ON UPDATE NO ACTION,
        CONSTRAINT "FK_student_attendance_audit_student" FOREIGN KEY ("studentId") REFERENCES "students"("id") ON DELETE CASCADE ON UPDATE NO ACTION,
        CONSTRAINT "FK_student_attendance_audit_changed_by" FOREIGN KEY ("changedById") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE NO ACTION
      )
    `);
    await queryRunner.query(`
      CREATE INDEX "IDX_student_attendance_audit_school_changed"
      ON "student_attendance_audit_logs" ("schoolId", "changedAt")
    `);
    await queryRunner.query(`
      CREATE INDEX "IDX_student_attendance_audit_session"
      ON "student_attendance_audit_logs" ("sessionId")
    `);
    await queryRunner.query(`
      CREATE INDEX "IDX_student_attendance_audit_student"
      ON "student_attendance_audit_logs" ("studentId")
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `DROP TABLE IF EXISTS "student_attendance_audit_logs"`,
    );
  }
}
