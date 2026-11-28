import { MigrationInterface, QueryRunner } from 'typeorm';

const resultRulePermissions = [
  {
    key: 'manage_result_rules',
    description: 'Create and manage configurable grading scales and formulas',
  },
  {
    key: 'view_result_rules',
    description: 'View grading scales and academic result formulas',
  },
];

export class AddAcademicResultRules1777527300000 implements MigrationInterface {
  name = 'AddAcademicResultRules1777527300000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE "grading_scales" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "status" varchar(20) NOT NULL DEFAULT 'PENDING',
        "createdAt" timestamptz NOT NULL DEFAULT now(),
        "updatedAt" timestamptz NOT NULL DEFAULT now(),
        "deletedAt" timestamptz,
        "createdById" uuid,
        "updatedById" uuid,
        "schoolId" uuid NOT NULL,
        "name" varchar(120) NOT NULL,
        "isDefault" boolean NOT NULL DEFAULT false,
        CONSTRAINT "PK_grading_scales_id" PRIMARY KEY ("id"),
        CONSTRAINT "UQ_grading_scales_school_name" UNIQUE ("schoolId", "name"),
        CONSTRAINT "FK_grading_scales_school" FOREIGN KEY ("schoolId") REFERENCES "schools"("id") ON DELETE CASCADE ON UPDATE NO ACTION
      )
    `);

    await queryRunner.query(`
      CREATE TABLE "grading_scale_bands" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "status" varchar(20) NOT NULL DEFAULT 'PENDING',
        "createdAt" timestamptz NOT NULL DEFAULT now(),
        "updatedAt" timestamptz NOT NULL DEFAULT now(),
        "deletedAt" timestamptz,
        "createdById" uuid,
        "updatedById" uuid,
        "gradingScaleId" uuid NOT NULL,
        "label" varchar(10) NOT NULL,
        "remark" varchar(80),
        "minScore" numeric(8,2) NOT NULL,
        "maxScore" numeric(8,2) NOT NULL,
        "sortOrder" int NOT NULL,
        CONSTRAINT "PK_grading_scale_bands_id" PRIMARY KEY ("id"),
        CONSTRAINT "FK_grading_scale_bands_scale" FOREIGN KEY ("gradingScaleId") REFERENCES "grading_scales"("id") ON DELETE CASCADE ON UPDATE NO ACTION
      )
    `);
    await queryRunner.query(`
      CREATE UNIQUE INDEX "IDX_grading_scale_bands_scale_label"
      ON "grading_scale_bands" ("gradingScaleId", "label")
    `);

    await queryRunner.query(`
      CREATE TABLE "result_formulas" (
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
        "classLevelId" uuid,
        "subjectId" uuid,
        "gradingScaleId" uuid NOT NULL,
        "name" varchar(120) NOT NULL,
        "isDefault" boolean NOT NULL DEFAULT false,
        CONSTRAINT "PK_result_formulas_id" PRIMARY KEY ("id"),
        CONSTRAINT "FK_result_formulas_school" FOREIGN KEY ("schoolId") REFERENCES "schools"("id") ON DELETE CASCADE ON UPDATE NO ACTION,
        CONSTRAINT "FK_result_formulas_year" FOREIGN KEY ("academicYearId") REFERENCES "academic_years"("id") ON DELETE CASCADE ON UPDATE NO ACTION,
        CONSTRAINT "FK_result_formulas_term" FOREIGN KEY ("academicTermId") REFERENCES "academic_terms"("id") ON DELETE CASCADE ON UPDATE NO ACTION,
        CONSTRAINT "FK_result_formulas_class_level" FOREIGN KEY ("classLevelId") REFERENCES "class_levels"("id") ON DELETE CASCADE ON UPDATE NO ACTION,
        CONSTRAINT "FK_result_formulas_subject" FOREIGN KEY ("subjectId") REFERENCES "subjects"("id") ON DELETE CASCADE ON UPDATE NO ACTION,
        CONSTRAINT "FK_result_formulas_grading_scale" FOREIGN KEY ("gradingScaleId") REFERENCES "grading_scales"("id") ON DELETE RESTRICT ON UPDATE NO ACTION
      )
    `);
    await queryRunner.query(`
      CREATE INDEX "IDX_result_formulas_scope"
      ON "result_formulas" ("schoolId", "academicYearId", "academicTermId", "classLevelId", "subjectId")
    `);

    await queryRunner.query(`
      CREATE TABLE "result_formula_components" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "status" varchar(20) NOT NULL DEFAULT 'PENDING',
        "createdAt" timestamptz NOT NULL DEFAULT now(),
        "updatedAt" timestamptz NOT NULL DEFAULT now(),
        "deletedAt" timestamptz,
        "createdById" uuid,
        "updatedById" uuid,
        "resultFormulaId" uuid NOT NULL,
        "componentType" varchar(40) NOT NULL,
        "examPeriodId" uuid,
        "weightPercent" numeric(5,2) NOT NULL,
        "sortOrder" int NOT NULL,
        CONSTRAINT "PK_result_formula_components_id" PRIMARY KEY ("id"),
        CONSTRAINT "FK_result_formula_components_formula" FOREIGN KEY ("resultFormulaId") REFERENCES "result_formulas"("id") ON DELETE CASCADE ON UPDATE NO ACTION,
        CONSTRAINT "FK_result_formula_components_exam_period" FOREIGN KEY ("examPeriodId") REFERENCES "exam_periods"("id") ON DELETE RESTRICT ON UPDATE NO ACTION
      )
    `);
    await queryRunner.query(`
      CREATE INDEX "IDX_result_formula_components_formula_type"
      ON "result_formula_components" ("resultFormulaId", "componentType", "examPeriodId")
    `);

    for (const permission of resultRulePermissions) {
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
      JOIN "permissions" p ON p."key" IN ('manage_result_rules', 'view_result_rules')
      WHERE r."name" IN ('Super Admin', 'Principal', 'Academic Admin')
      ON CONFLICT ("roleId", "permissionId") DO NOTHING
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS "result_formula_components"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "result_formulas"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "grading_scale_bands"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "grading_scales"`);
    await queryRunner.query(`
      DELETE FROM "role_permissions"
      WHERE "permissionId" IN (
        SELECT "id" FROM "permissions"
        WHERE "key" IN ('manage_result_rules', 'view_result_rules')
      )
    `);
    await queryRunner.query(`
      DELETE FROM "permissions"
      WHERE "key" IN ('manage_result_rules', 'view_result_rules')
    `);
  }
}
