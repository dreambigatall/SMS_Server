import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddDeleteStudentsPermission1777527700000 implements MigrationInterface {
  name = 'AddDeleteStudentsPermission1777527700000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      INSERT INTO "permissions" ("id", "status", "createdAt", "updatedAt", "key", "description")
      VALUES (
        uuid_generate_v4(),
        'ACTIVE',
        now(),
        now(),
        'delete_students',
        'Soft-delete student records without academic history'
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
      JOIN "permissions" p ON p."key" = 'delete_students'
      WHERE r."isSystemRole" = true
         OR r."name" IN ('Principal', 'Academic Admin', 'Registrar')
      ON CONFLICT ("roleId", "permissionId") DO NOTHING
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      DELETE FROM "role_permissions"
      WHERE "permissionId" IN (
        SELECT "id" FROM "permissions" WHERE "key" = 'delete_students'
      )
    `);
    await queryRunner.query(`
      DELETE FROM "permissions" WHERE "key" = 'delete_students'
    `);
  }
}
