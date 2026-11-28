import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddPublishedReportCards1777527400000 implements MigrationInterface {
  name = 'AddPublishedReportCards1777527400000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE "published_report_cards" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "status" varchar(20) NOT NULL DEFAULT 'PENDING',
        "createdAt" timestamptz NOT NULL DEFAULT now(),
        "updatedAt" timestamptz NOT NULL DEFAULT now(),
        "deletedAt" timestamptz,
        "createdById" uuid,
        "updatedById" uuid,
        "schoolId" uuid NOT NULL,
        "studentId" uuid NOT NULL,
        "sectionId" uuid NOT NULL,
        "academicYearId" uuid NOT NULL,
        "academicTermId" uuid,
        "reportStatus" varchar(20) NOT NULL,
        "snapshot" jsonb NOT NULL,
        "averageScore" numeric(8,2),
        "isComplete" boolean NOT NULL DEFAULT false,
        "publishedAt" timestamptz NOT NULL,
        "publishedById" uuid NOT NULL,
        "lockedAt" timestamptz,
        "lockedById" uuid,
        CONSTRAINT "PK_published_report_cards_id" PRIMARY KEY ("id"),
        CONSTRAINT "FK_published_report_cards_school" FOREIGN KEY ("schoolId") REFERENCES "schools"("id") ON DELETE CASCADE ON UPDATE NO ACTION,
        CONSTRAINT "FK_published_report_cards_student" FOREIGN KEY ("studentId") REFERENCES "students"("id") ON DELETE CASCADE ON UPDATE NO ACTION,
        CONSTRAINT "FK_published_report_cards_section" FOREIGN KEY ("sectionId") REFERENCES "sections"("id") ON DELETE CASCADE ON UPDATE NO ACTION,
        CONSTRAINT "FK_published_report_cards_year" FOREIGN KEY ("academicYearId") REFERENCES "academic_years"("id") ON DELETE CASCADE ON UPDATE NO ACTION,
        CONSTRAINT "FK_published_report_cards_term" FOREIGN KEY ("academicTermId") REFERENCES "academic_terms"("id") ON DELETE CASCADE ON UPDATE NO ACTION,
        CONSTRAINT "FK_published_report_cards_published_by" FOREIGN KEY ("publishedById") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE NO ACTION,
        CONSTRAINT "FK_published_report_cards_locked_by" FOREIGN KEY ("lockedById") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE NO ACTION
      )
    `);
    await queryRunner.query(`
      CREATE UNIQUE INDEX "IDX_published_report_cards_unique_scope"
      ON "published_report_cards" ("studentId", "academicYearId", "academicTermId")
    `);
    await queryRunner.query(`
      CREATE INDEX "IDX_published_report_cards_school_year"
      ON "published_report_cards" ("schoolId", "academicYearId", "academicTermId")
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS "published_report_cards"`);
  }
}
