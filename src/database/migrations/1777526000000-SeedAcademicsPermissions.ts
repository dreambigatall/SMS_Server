import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Permission rows are not created by schema migrations alone; `seed:permissions`
 * reads `permissions.catalog.ts`. This migration inserts the academics permission
 * keys so `migration:run` keeps the DB aligned for fresh environments and CI.
 */
export class SeedAcademicsPermissions1777526000000 implements MigrationInterface {
  name = 'SeedAcademicsPermissions1777526000000';

  private readonly keys = [
    'manage_academic_years',
    'manage_academic_terms',
    'manage_class_levels',
    'manage_sections',
    'manage_subjects',
    'manage_teacher_assignments',
    'manage_enrollments',
  ] as const;

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      INSERT INTO "permissions" ("id", "status", "createdAt", "updatedAt", "key", "description")
      VALUES
        (uuid_generate_v4(), 'ACTIVE', now(), now(), 'manage_academic_years', 'Create and manage academic years'),
        (uuid_generate_v4(), 'ACTIVE', now(), now(), 'manage_academic_terms', 'Create and manage academic terms'),
        (uuid_generate_v4(), 'ACTIVE', now(), now(), 'manage_class_levels', 'Create and manage class levels (grades)'),
        (uuid_generate_v4(), 'ACTIVE', now(), now(), 'manage_sections', 'Create and manage sections under class levels'),
        (uuid_generate_v4(), 'ACTIVE', now(), now(), 'manage_subjects', 'Create and manage subjects (courses)'),
        (uuid_generate_v4(), 'ACTIVE', now(), now(), 'manage_teacher_assignments', 'Assign teachers to subjects, sections, and academic years'),
        (uuid_generate_v4(), 'ACTIVE', now(), now(), 'manage_enrollments', 'Enroll students into sections for a year')
      ON CONFLICT ("key") DO UPDATE SET
        "description" = EXCLUDED."description",
        "status" = 'ACTIVE',
        "updatedAt" = now()
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    const list = this.keys.map((k) => `'${k}'`).join(', ');
    await queryRunner.query(`
      DELETE FROM "role_permissions"
      WHERE "permissionId" IN (
        SELECT "id" FROM "permissions" WHERE "key" IN (${list})
      )
    `);
    await queryRunner.query(`
      DELETE FROM "permissions" WHERE "key" IN (${list})
    `);
  }
}
