import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddViewAcademicsPermission1777526700000 implements MigrationInterface {
  name = 'AddViewAcademicsPermission1777526700000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      INSERT INTO "permissions" ("id", "status", "createdAt", "updatedAt", "key", "description")
      VALUES (
        uuid_generate_v4(),
        'ACTIVE',
        now(),
        now(),
        'view_academics',
        'View academic years, terms, classes, streams, sections, and subjects'
      )
      ON CONFLICT ("key") DO UPDATE SET
        "description" = EXCLUDED."description",
        "status" = 'ACTIVE',
        "updatedAt" = now()
    `);

    await queryRunner.query(`
      INSERT INTO "role_permissions" ("roleId", "permissionId")
      SELECT r."id", p."id"
      FROM "roles" r
      JOIN "permissions" p ON p."key" = 'view_academics'
      WHERE r."name" IN ('Principal', 'Academic Admin', 'Registrar')
      ON CONFLICT ("roleId", "permissionId") DO NOTHING
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      DELETE FROM "role_permissions"
      WHERE "permissionId" IN (
        SELECT "id" FROM "permissions" WHERE "key" = 'view_academics'
      )
    `);
    await queryRunner.query(`
      DELETE FROM "permissions" WHERE "key" = 'view_academics'
    `);
  }
}
