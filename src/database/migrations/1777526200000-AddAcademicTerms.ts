import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddAcademicTerms1777526200000 implements MigrationInterface {
  name = 'AddAcademicTerms1777526200000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE "academic_terms" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "status" character varying(20) NOT NULL DEFAULT 'PENDING',
        "createdAt" timestamptz NOT NULL DEFAULT now(),
        "updatedAt" timestamptz NOT NULL DEFAULT now(),
        "createdById" uuid,
        "updatedById" uuid,
        "deletedAt" timestamptz,
        "schoolId" uuid NOT NULL,
        "academicYearId" uuid NOT NULL,
        "name" character varying(80) NOT NULL,
        "type" character varying(30) NOT NULL DEFAULT 'CUSTOM',
        "code" character varying(30),
        "sortOrder" integer NOT NULL,
        "startDate" date NOT NULL,
        "endDate" date NOT NULL,
        "isCurrent" boolean NOT NULL DEFAULT false,
        CONSTRAINT "PK_academic_terms_id" PRIMARY KEY ("id"),
        CONSTRAINT "FK_academic_terms_school" FOREIGN KEY ("schoolId") REFERENCES "schools"("id") ON DELETE CASCADE ON UPDATE NO ACTION,
        CONSTRAINT "FK_academic_terms_academic_year" FOREIGN KEY ("academicYearId") REFERENCES "academic_years"("id") ON DELETE CASCADE ON UPDATE NO ACTION
      )
    `);

    await queryRunner.query(`
      CREATE INDEX "IDX_academic_terms_school_year"
      ON "academic_terms" ("schoolId", "academicYearId")
    `);

    await queryRunner.query(`
      CREATE UNIQUE INDEX "IDX_academic_terms_school_year_sort"
      ON "academic_terms" ("schoolId", "academicYearId", "sortOrder")
      WHERE "deletedAt" IS NULL
    `);

    await queryRunner.query(`
      CREATE UNIQUE INDEX "IDX_academic_terms_school_year_name"
      ON "academic_terms" ("schoolId", "academicYearId", "name")
      WHERE "deletedAt" IS NULL
    `);

    await queryRunner.query(`
      CREATE UNIQUE INDEX "IDX_academic_terms_school_year_code"
      ON "academic_terms" ("schoolId", "academicYearId", "code")
      WHERE "code" IS NOT NULL AND "deletedAt" IS NULL
    `);

    await queryRunner.query(`
      CREATE UNIQUE INDEX "IDX_academic_terms_current_per_year"
      ON "academic_terms" ("academicYearId")
      WHERE "isCurrent" = true AND "deletedAt" IS NULL
    `);

    await queryRunner.query(`
      INSERT INTO "permissions" ("id", "status", "createdAt", "updatedAt", "key", "description")
      VALUES (uuid_generate_v4(), 'ACTIVE', now(), now(), 'manage_academic_terms', 'Create and manage academic terms')
      ON CONFLICT ("key") DO UPDATE SET
        "description" = EXCLUDED."description",
        "status" = 'ACTIVE',
        "updatedAt" = now()
    `);

    await queryRunner.query(`
      INSERT INTO "role_permissions" ("roleId", "permissionId")
      SELECT r."id", p."id"
      FROM "roles" r
      CROSS JOIN "permissions" p
      WHERE r."isSystemRole" = true
        AND p."key" = 'manage_academic_terms'
      ON CONFLICT ("roleId", "permissionId") DO NOTHING
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      DELETE FROM "role_permissions"
      WHERE "permissionId" IN (
        SELECT "id" FROM "permissions" WHERE "key" = 'manage_academic_terms'
      )
    `);
    await queryRunner.query(`
      DELETE FROM "permissions" WHERE "key" = 'manage_academic_terms'
    `);
    await queryRunner.query(
      `DROP INDEX IF EXISTS "IDX_academic_terms_current_per_year"`,
    );
    await queryRunner.query(
      `DROP INDEX IF EXISTS "IDX_academic_terms_school_year_code"`,
    );
    await queryRunner.query(
      `DROP INDEX IF EXISTS "IDX_academic_terms_school_year_name"`,
    );
    await queryRunner.query(
      `DROP INDEX IF EXISTS "IDX_academic_terms_school_year_sort"`,
    );
    await queryRunner.query(
      `DROP INDEX IF EXISTS "IDX_academic_terms_school_year"`,
    );
    await queryRunner.query(`DROP TABLE IF EXISTS "academic_terms"`);
  }
}
