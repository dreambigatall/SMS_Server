import { MigrationInterface, QueryRunner } from 'typeorm';

export class AcademicsTables1777525000000 implements MigrationInterface {
  name = 'AcademicsTables1777525000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE "academic_years" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "status" character varying(20) NOT NULL DEFAULT 'PENDING',
        "createdAt" timestamptz NOT NULL DEFAULT now(),
        "updatedAt" timestamptz NOT NULL DEFAULT now(),
        "createdById" uuid,
        "updatedById" uuid,
        "deletedAt" timestamptz,
        "schoolId" uuid NOT NULL,
        "name" character varying(50) NOT NULL,
        "startDate" date NOT NULL,
        "endDate" date NOT NULL,
        "isCurrent" boolean NOT NULL DEFAULT false,
        CONSTRAINT "PK_academic_years_id" PRIMARY KEY ("id"),
        CONSTRAINT "FK_academic_years_school" FOREIGN KEY ("schoolId") REFERENCES "schools"("id") ON DELETE CASCADE ON UPDATE NO ACTION
      )
    `);

    await queryRunner.query(`
      CREATE INDEX "IDX_academic_years_school_is_current"
      ON "academic_years" ("schoolId", "isCurrent")
    `);

    await queryRunner.query(`
      CREATE TABLE "class_levels" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "status" character varying(20) NOT NULL DEFAULT 'PENDING',
        "createdAt" timestamptz NOT NULL DEFAULT now(),
        "updatedAt" timestamptz NOT NULL DEFAULT now(),
        "createdById" uuid,
        "updatedById" uuid,
        "deletedAt" timestamptz,
        "schoolId" uuid NOT NULL,
        "name" character varying(50) NOT NULL,
        CONSTRAINT "PK_class_levels_id" PRIMARY KEY ("id"),
        CONSTRAINT "FK_class_levels_school" FOREIGN KEY ("schoolId") REFERENCES "schools"("id") ON DELETE CASCADE ON UPDATE NO ACTION
      )
    `);

    await queryRunner.query(`
      CREATE TABLE "sections" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "status" character varying(20) NOT NULL DEFAULT 'PENDING',
        "createdAt" timestamptz NOT NULL DEFAULT now(),
        "updatedAt" timestamptz NOT NULL DEFAULT now(),
        "createdById" uuid,
        "updatedById" uuid,
        "deletedAt" timestamptz,
        "schoolId" uuid NOT NULL,
        "classLevelId" uuid NOT NULL,
        "name" character varying(50) NOT NULL,
        "roomNumber" character varying(50),
        CONSTRAINT "PK_sections_id" PRIMARY KEY ("id"),
        CONSTRAINT "FK_sections_school" FOREIGN KEY ("schoolId") REFERENCES "schools"("id") ON DELETE CASCADE ON UPDATE NO ACTION,
        CONSTRAINT "FK_sections_class_level" FOREIGN KEY ("classLevelId") REFERENCES "class_levels"("id") ON DELETE CASCADE ON UPDATE NO ACTION
      )
    `);

    await queryRunner.query(`
      CREATE INDEX "IDX_sections_school_class_level"
      ON "sections" ("schoolId", "classLevelId")
    `);

    await queryRunner.query(`
      CREATE TABLE "subjects" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "status" character varying(20) NOT NULL DEFAULT 'PENDING',
        "createdAt" timestamptz NOT NULL DEFAULT now(),
        "updatedAt" timestamptz NOT NULL DEFAULT now(),
        "createdById" uuid,
        "updatedById" uuid,
        "deletedAt" timestamptz,
        "schoolId" uuid NOT NULL,
        "name" character varying(100) NOT NULL,
        "code" character varying(50) NOT NULL,
        CONSTRAINT "PK_subjects_id" PRIMARY KEY ("id"),
        CONSTRAINT "FK_subjects_school" FOREIGN KEY ("schoolId") REFERENCES "schools"("id") ON DELETE CASCADE ON UPDATE NO ACTION,
        CONSTRAINT "UQ_subjects_school_code" UNIQUE ("schoolId", "code")
      )
    `);

    await queryRunner.query(`
      CREATE TABLE "teacher_assignments" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "status" character varying(20) NOT NULL DEFAULT 'PENDING',
        "createdAt" timestamptz NOT NULL DEFAULT now(),
        "updatedAt" timestamptz NOT NULL DEFAULT now(),
        "createdById" uuid,
        "updatedById" uuid,
        "deletedAt" timestamptz,
        "teacherId" uuid NOT NULL,
        "subjectId" uuid NOT NULL,
        "sectionId" uuid NOT NULL,
        "academicYearId" uuid NOT NULL,
        "role" character varying(20) NOT NULL DEFAULT 'PRIMARY',
        CONSTRAINT "PK_teacher_assignments_id" PRIMARY KEY ("id"),
        CONSTRAINT "FK_teacher_assignments_teacher" FOREIGN KEY ("teacherId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE NO ACTION,
        CONSTRAINT "FK_teacher_assignments_subject" FOREIGN KEY ("subjectId") REFERENCES "subjects"("id") ON DELETE CASCADE ON UPDATE NO ACTION,
        CONSTRAINT "FK_teacher_assignments_section" FOREIGN KEY ("sectionId") REFERENCES "sections"("id") ON DELETE CASCADE ON UPDATE NO ACTION,
        CONSTRAINT "FK_teacher_assignments_academic_year" FOREIGN KEY ("academicYearId") REFERENCES "academic_years"("id") ON DELETE CASCADE ON UPDATE NO ACTION,
        CONSTRAINT "UQ_teacher_assignments_slot" UNIQUE ("teacherId", "subjectId", "sectionId", "academicYearId")
      )
    `);

    await queryRunner.query(`
      CREATE TABLE "section_enrollments" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "status" character varying(20) NOT NULL DEFAULT 'PENDING',
        "createdAt" timestamptz NOT NULL DEFAULT now(),
        "updatedAt" timestamptz NOT NULL DEFAULT now(),
        "createdById" uuid,
        "updatedById" uuid,
        "deletedAt" timestamptz,
        "schoolId" uuid NOT NULL,
        "studentId" uuid NOT NULL,
        "sectionId" uuid NOT NULL,
        "academicYearId" uuid NOT NULL,
        CONSTRAINT "PK_section_enrollments_id" PRIMARY KEY ("id"),
        CONSTRAINT "FK_section_enrollments_school" FOREIGN KEY ("schoolId") REFERENCES "schools"("id") ON DELETE CASCADE ON UPDATE NO ACTION,
        CONSTRAINT "FK_section_enrollments_student" FOREIGN KEY ("studentId") REFERENCES "students"("id") ON DELETE CASCADE ON UPDATE NO ACTION,
        CONSTRAINT "FK_section_enrollments_section" FOREIGN KEY ("sectionId") REFERENCES "sections"("id") ON DELETE CASCADE ON UPDATE NO ACTION,
        CONSTRAINT "FK_section_enrollments_academic_year" FOREIGN KEY ("academicYearId") REFERENCES "academic_years"("id") ON DELETE CASCADE ON UPDATE NO ACTION,
        CONSTRAINT "UQ_section_enrollments_student_year" UNIQUE ("studentId", "academicYearId")
      )
    `);

    await queryRunner.query(`
      CREATE INDEX "IDX_section_enrollments_section_year"
      ON "section_enrollments" ("sectionId", "academicYearId")
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP INDEX IF EXISTS "IDX_section_enrollments_section_year"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "section_enrollments"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "teacher_assignments"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "subjects"`);
    await queryRunner.query(`DROP INDEX IF EXISTS "IDX_sections_school_class_level"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "sections"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "class_levels"`);
    await queryRunner.query(`DROP INDEX IF EXISTS "IDX_academic_years_school_is_current"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "academic_years"`);
  }
}
