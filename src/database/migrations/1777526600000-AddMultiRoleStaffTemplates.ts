import { MigrationInterface, QueryRunner } from 'typeorm';

const templates = [
  {
    name: 'Principal',
    description: 'School leadership role with broad operational access',
    keys: [
      'manage_roles',
      'generate_invite_codes',
      'approve_users',
      'create_student',
      'view_students',
      'edit_students',
      'generate_reports',
      'manage_academic_years',
      'manage_academic_terms',
      'manage_class_levels',
      'manage_sections',
      'manage_subjects',
      'manage_teacher_assignments',
      'manage_enrollments',
    ],
  },
  {
    name: 'Academic Admin',
    description: 'Manages academic structure, staffing, and enrollment',
    keys: [
      'create_student',
      'view_students',
      'edit_students',
      'generate_reports',
      'manage_academic_years',
      'manage_academic_terms',
      'manage_class_levels',
      'manage_sections',
      'manage_subjects',
      'manage_teacher_assignments',
      'manage_enrollments',
    ],
  },
  {
    name: 'Registrar',
    description: 'Manages student records and enrollment operations',
    keys: [
      'create_student',
      'view_students',
      'edit_students',
      'manage_enrollments',
    ],
  },
  {
    name: 'Teacher',
    description: 'Teaching staff with student and own-assignment access',
    keys: ['view_students'],
  },
  {
    name: 'Homeroom Teacher',
    description: 'Additional section responsibility for assigned teachers',
    keys: ['view_students'],
  },
  {
    name: 'Accountant',
    description: 'Finance staff role',
    keys: ['view_fees'],
  },
  {
    name: 'Librarian',
    description: 'Library staff role with limited system access',
    keys: [],
  },
  {
    name: 'Driver',
    description: 'Transport staff role with limited system access',
    keys: [],
  },
  {
    name: 'Security',
    description: 'Security staff role with limited system access',
    keys: [],
  },
  {
    name: 'Nurse',
    description: 'Health staff role with limited system access',
    keys: [],
  },
  {
    name: 'Counselor',
    description: 'Student support staff role',
    keys: ['view_students'],
  },
  {
    name: 'General Staff',
    description: 'Default low-permission staff role',
    keys: [],
  },
];

export class AddMultiRoleStaffTemplates1777526600000 implements MigrationInterface {
  name = 'AddMultiRoleStaffTemplates1777526600000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE "user_roles" (
        "userId" uuid NOT NULL,
        "roleId" uuid NOT NULL,
        CONSTRAINT "PK_user_roles" PRIMARY KEY ("userId", "roleId"),
        CONSTRAINT "FK_user_roles_user" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE NO ACTION,
        CONSTRAINT "FK_user_roles_role" FOREIGN KEY ("roleId") REFERENCES "roles"("id") ON DELETE CASCADE ON UPDATE NO ACTION
      )
    `);

    await queryRunner.query(`
      CREATE TABLE "invite_code_roles" (
        "inviteCodeId" uuid NOT NULL,
        "roleId" uuid NOT NULL,
        CONSTRAINT "PK_invite_code_roles" PRIMARY KEY ("inviteCodeId", "roleId"),
        CONSTRAINT "FK_invite_code_roles_invite" FOREIGN KEY ("inviteCodeId") REFERENCES "invite_codes"("id") ON DELETE CASCADE ON UPDATE NO ACTION,
        CONSTRAINT "FK_invite_code_roles_role" FOREIGN KEY ("roleId") REFERENCES "roles"("id") ON DELETE CASCADE ON UPDATE NO ACTION
      )
    `);

    await queryRunner.query(`
      INSERT INTO "user_roles" ("userId", "roleId")
      SELECT "id", "roleId"
      FROM "users"
      ON CONFLICT ("userId", "roleId") DO NOTHING
    `);

    await queryRunner.query(`
      INSERT INTO "invite_code_roles" ("inviteCodeId", "roleId")
      SELECT "id", "roleId"
      FROM "invite_codes"
      ON CONFLICT ("inviteCodeId", "roleId") DO NOTHING
    `);

    for (const template of templates) {
      await queryRunner.query(
        `
          INSERT INTO "roles" ("id", "status", "createdAt", "updatedAt", "schoolId", "name", "description", "isSystemRole")
          SELECT uuid_generate_v4(), 'ACTIVE', now(), now(), s."id", $1, $2, true
          FROM "schools" s
          ON CONFLICT ("schoolId", "name") DO UPDATE SET
            "description" = EXCLUDED."description",
            "isSystemRole" = true,
            "status" = 'ACTIVE',
            "updatedAt" = now()
        `,
        [template.name, template.description],
      );

      if (template.keys.length) {
        await queryRunner.query(
          `
            INSERT INTO "role_permissions" ("roleId", "permissionId")
            SELECT r."id", p."id"
            FROM "roles" r
            JOIN "permissions" p ON p."key" = ANY($2)
            WHERE r."name" = $1
            ON CONFLICT ("roleId", "permissionId") DO NOTHING
          `,
          [template.name, template.keys],
        );
      }
    }
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS "invite_code_roles"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "user_roles"`);
    const names = templates.map((template) => template.name);
    await queryRunner.query(
      `
        DELETE FROM "role_permissions"
        WHERE "roleId" IN (
          SELECT "id" FROM "roles" WHERE "name" = ANY($1)
        )
      `,
      [names],
    );
    await queryRunner.query(`DELETE FROM "roles" WHERE "name" = ANY($1)`, [
      names,
    ]);
  }
}
