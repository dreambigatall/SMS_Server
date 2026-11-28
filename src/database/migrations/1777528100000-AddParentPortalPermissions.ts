import { MigrationInterface, QueryRunner } from 'typeorm';

const parentPermissionKeys = [
  'view_parent_portal',
  'view_child_attendance',
  'view_child_report_cards',
];

export class AddParentPortalPermissions1777528100000 implements MigrationInterface {
  name = 'AddParentPortalPermissions1777528100000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    for (const key of parentPermissionKeys) {
      await queryRunner.query(
        `
          INSERT INTO "permissions" ("id", "status", "createdAt", "updatedAt", "key", "description")
          VALUES (
            uuid_generate_v4(),
            'ACTIVE',
            now(),
            now(),
            $1,
            $2
          )
          ON CONFLICT ("key") DO UPDATE SET
            "description" = EXCLUDED."description",
            "status" = 'ACTIVE',
            "updatedAt" = now()
        `,
        [
          key,
          key === 'view_parent_portal'
            ? 'Access the parent portal and view linked children'
            : key === 'view_child_attendance'
              ? 'View attendance records for linked children'
              : 'View published report cards for linked children',
        ],
      );
    }

    await queryRunner.query(`
      INSERT INTO "roles" ("id", "status", "createdAt", "updatedAt", "schoolId", "name", "description", "isSystemRole")
      SELECT uuid_generate_v4(), 'ACTIVE', now(), now(), s."id", 'Parent', 'Parent portal access for linked children', true
      FROM "schools" s
      WHERE NOT EXISTS (
        SELECT 1
        FROM "roles" r
        WHERE r."schoolId" = s."id"
          AND r."name" = 'Parent'
          AND r."deletedAt" IS NULL
      )
    `);

    await queryRunner.query(`
      UPDATE "roles"
      SET
        "description" = 'Parent portal access for linked children',
        "isSystemRole" = true,
        "status" = 'ACTIVE',
        "updatedAt" = now()
      WHERE "name" = 'Parent'
        AND "deletedAt" IS NULL
    `);

    await queryRunner.query(
      `
        INSERT INTO "role_permissions" ("roleId", "permissionId")
        SELECT r."id", p."id"
        FROM "roles" r
        JOIN "permissions" p ON p."key" = ANY($1)
        WHERE r."name" = 'Parent'
        ON CONFLICT ("roleId", "permissionId") DO NOTHING
      `,
      [parentPermissionKeys],
    );

    await queryRunner.query(
      `
        INSERT INTO "user_roles" ("userId", "roleId")
        SELECT u."id", r."id"
        FROM "users" u
        JOIN "parent_profiles" pp ON pp."userId" = u."id" AND pp."deletedAt" IS NULL
        JOIN "roles" r ON r."schoolId" = u."schoolId" AND r."name" = 'Parent'
        ON CONFLICT ("userId", "roleId") DO NOTHING
      `,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      DELETE FROM "role_permissions"
      WHERE "roleId" IN (SELECT "id" FROM "roles" WHERE "name" = 'Parent')
    `);
    await queryRunner.query(`DELETE FROM "roles" WHERE "name" = 'Parent'`);
    await queryRunner.query(`
      DELETE FROM "role_permissions"
      WHERE "permissionId" IN (
        SELECT "id" FROM "permissions" WHERE "key" = ANY($1)
      )
    `, [parentPermissionKeys]);
    await queryRunner.query(`
      DELETE FROM "permissions" WHERE "key" = ANY($1)
    `, [parentPermissionKeys]);
  }
}
