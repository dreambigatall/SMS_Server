import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Onboarding snapshots permissions at school-creation time. System roles
 * (`isSystemRole`, e.g. "Super Admin") need new permission rows linked in
 * `role_permissions` when the catalog grows.
 */
export class GrantAcademicsPermissionsToSystemRoles1777526100000 implements MigrationInterface {
  name = 'GrantAcademicsPermissionsToSystemRoles1777526100000';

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
    const list = this.keys.map((k) => `'${k}'`).join(', ');
    await queryRunner.query(`
      INSERT INTO "role_permissions" ("roleId", "permissionId")
      SELECT r."id", p."id"
      FROM "roles" r
      CROSS JOIN "permissions" p
      WHERE r."isSystemRole" = true
        AND p."key" IN (${list})
      ON CONFLICT ("roleId", "permissionId") DO NOTHING
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    const list = this.keys.map((k) => `'${k}'`).join(', ');
    await queryRunner.query(`
      DELETE FROM "role_permissions" AS rp
      USING "roles" AS r, "permissions" AS p
      WHERE rp."roleId" = r."id"
        AND rp."permissionId" = p."id"
        AND r."isSystemRole" = true
        AND p."key" IN (${list})
    `);
  }
}
