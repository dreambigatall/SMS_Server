import { MigrationInterface, QueryRunner } from 'typeorm';

const permissions: Array<[string, string]> = [
  [
    'manage_student_accounts',
    'Create, reset and disable student login accounts',
  ],
  ['view_student_portal', 'Access the student portal for your own records'],
];

const staffRolesWithAccountManagement = [
  'Super Admin',
  'Principal',
  'Academic Admin',
  'Registrar',
];

export class AddStudentAccounts1777528400000 implements MigrationInterface {
  name = 'AddStudentAccounts1777528400000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    // Student accounts may sign in with school code + admission number only.
    await queryRunner.query(
      `ALTER TABLE "users" ALTER COLUMN "email" DROP NOT NULL`,
    );
    await queryRunner.query(
      `ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "mustChangePassword" boolean NOT NULL DEFAULT false`,
    );

    await queryRunner.query(`
      CREATE TABLE "student_profiles" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "status" character varying(20) NOT NULL DEFAULT 'PENDING',
        "createdAt" timestamptz NOT NULL DEFAULT now(),
        "updatedAt" timestamptz NOT NULL DEFAULT now(),
        "createdById" uuid,
        "updatedById" uuid,
        "deletedAt" timestamptz,
        "schoolId" uuid NOT NULL,
        "userId" uuid NOT NULL,
        "studentId" uuid NOT NULL,
        CONSTRAINT "PK_student_profiles_id" PRIMARY KEY ("id"),
        CONSTRAINT "FK_student_profiles_school" FOREIGN KEY ("schoolId") REFERENCES "schools"("id") ON DELETE CASCADE ON UPDATE NO ACTION,
        CONSTRAINT "FK_student_profiles_user" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE NO ACTION,
        CONSTRAINT "FK_student_profiles_student" FOREIGN KEY ("studentId") REFERENCES "students"("id") ON DELETE CASCADE ON UPDATE NO ACTION
      )
    `);
    await queryRunner.query(`
      CREATE UNIQUE INDEX "IDX_student_profiles_user_active"
      ON "student_profiles" ("userId")
      WHERE "deletedAt" IS NULL
    `);
    await queryRunner.query(`
      CREATE UNIQUE INDEX "IDX_student_profiles_student_active"
      ON "student_profiles" ("studentId")
      WHERE "deletedAt" IS NULL
    `);
    await queryRunner.query(`
      CREATE INDEX "IDX_student_profiles_school" ON "student_profiles" ("schoolId")
    `);

    for (const [key, description] of permissions) {
      await queryRunner.query(
        `
          INSERT INTO "permissions" ("id", "status", "createdAt", "updatedAt", "key", "description")
          VALUES (uuid_generate_v4(), 'ACTIVE', now(), now(), $1, $2)
          ON CONFLICT ("key") DO UPDATE SET
            "description" = EXCLUDED."description",
            "status" = 'ACTIVE',
            "updatedAt" = now()
        `,
        [key, description],
      );
    }

    // One "Student" system role per school (new schools get it from the
    // default role templates).
    await queryRunner.query(`
      INSERT INTO "roles" ("id", "status", "createdAt", "updatedAt", "schoolId", "name", "description", "isSystemRole")
      SELECT uuid_generate_v4(), 'ACTIVE', now(), now(), s."id", 'Student', 'Student portal access for the signed-in student', true
      FROM "schools" s
      WHERE NOT EXISTS (
        SELECT 1 FROM "roles" r
        WHERE r."schoolId" = s."id" AND r."name" = 'Student' AND r."deletedAt" IS NULL
      )
    `);

    await queryRunner.query(`
      INSERT INTO "role_permissions" ("roleId", "permissionId")
      SELECT r."id", p."id"
      FROM "roles" r
      JOIN "permissions" p ON p."key" = 'view_student_portal'
      WHERE r."name" = 'Student' AND r."deletedAt" IS NULL
      ON CONFLICT ("roleId", "permissionId") DO NOTHING
    `);

    await queryRunner.query(
      `
        INSERT INTO "role_permissions" ("roleId", "permissionId")
        SELECT r."id", p."id"
        FROM "roles" r
        JOIN "permissions" p ON p."key" = 'manage_student_accounts'
        WHERE r."name" = ANY($1) AND r."deletedAt" IS NULL
        ON CONFLICT ("roleId", "permissionId") DO NOTHING
      `,
      [staffRolesWithAccountManagement],
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    const keys = permissions.map(([key]) => key);
    await queryRunner.query(
      `
        DELETE FROM "role_permissions"
        WHERE "permissionId" IN (SELECT "id" FROM "permissions" WHERE "key" = ANY($1))
      `,
      [keys],
    );
    await queryRunner.query(
      `
        DELETE FROM "roles" r
        WHERE r."name" = 'Student'
          AND NOT EXISTS (SELECT 1 FROM "users" u WHERE u."roleId" = r."id")
      `,
    );
    await queryRunner.query(`DELETE FROM "permissions" WHERE "key" = ANY($1)`, [
      keys,
    ]);

    await queryRunner.query(`DROP TABLE IF EXISTS "student_profiles"`);
    await queryRunner.query(
      `ALTER TABLE "users" DROP COLUMN IF EXISTS "mustChangePassword"`,
    );
    // Restore NOT NULL; accounts created without email get a placeholder.
    await queryRunner.query(`
      UPDATE "users"
      SET "email" = 'no-email+' || "id" || '@invalid.local'
      WHERE "email" IS NULL
    `);
    await queryRunner.query(
      `ALTER TABLE "users" ALTER COLUMN "email" SET NOT NULL`,
    );
  }
}
