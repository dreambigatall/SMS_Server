import { MigrationInterface, QueryRunner } from 'typeorm';

const attendancePermissionKeys = [
  'take_attendance',
  'view_attendance',
  'manage_attendance',
];

export class GrantAttendanceToSuperAdmin1777526900000 implements MigrationInterface {
  name = 'GrantAttendanceToSuperAdmin1777526900000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `
        INSERT INTO "role_permissions" ("roleId", "permissionId")
        SELECT r."id", p."id"
        FROM "roles" r
        JOIN "permissions" p ON p."key" = ANY($1)
        WHERE r."name" = 'Super Admin'
        ON CONFLICT ("roleId", "permissionId") DO NOTHING
      `,
      [attendancePermissionKeys],
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `
        DELETE FROM "role_permissions" rp
        USING "roles" r, "permissions" p
        WHERE rp."roleId" = r."id"
          AND rp."permissionId" = p."id"
          AND r."name" = 'Super Admin'
          AND p."key" = ANY($1)
      `,
      [attendancePermissionKeys],
    );
  }
}
