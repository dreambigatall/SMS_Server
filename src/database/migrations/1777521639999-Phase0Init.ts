import { MigrationInterface, QueryRunner } from 'typeorm';

export class Phase0Init1777521639999 implements MigrationInterface {
  name = 'Phase0Init1777521639999';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`CREATE EXTENSION IF NOT EXISTS "uuid-ossp"`);

    await queryRunner.query(`
      CREATE TABLE "schools" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "status" character varying(20) NOT NULL DEFAULT 'PENDING',
        "createdAt" timestamptz NOT NULL DEFAULT now(),
        "updatedAt" timestamptz NOT NULL DEFAULT now(),
        "createdById" uuid,
        "updatedById" uuid,
        "schoolName" character varying(255) NOT NULL,
        "schoolCode" character varying(50) NOT NULL,
        "contactEmail" character varying(255) NOT NULL,
        "address" character varying(255),
        CONSTRAINT "PK_schools_id" PRIMARY KEY ("id"),
        CONSTRAINT "UQ_schools_schoolCode" UNIQUE ("schoolCode")
      )
    `);

    await queryRunner.query(`
      CREATE TABLE "permissions" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "status" character varying(20) NOT NULL DEFAULT 'PENDING',
        "createdAt" timestamptz NOT NULL DEFAULT now(),
        "updatedAt" timestamptz NOT NULL DEFAULT now(),
        "createdById" uuid,
        "updatedById" uuid,
        "key" character varying(100) NOT NULL,
        "description" character varying(255),
        CONSTRAINT "PK_permissions_id" PRIMARY KEY ("id"),
        CONSTRAINT "UQ_permissions_key" UNIQUE ("key")
      )
    `);

    await queryRunner.query(`
      CREATE TABLE "roles" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "status" character varying(20) NOT NULL DEFAULT 'PENDING',
        "createdAt" timestamptz NOT NULL DEFAULT now(),
        "updatedAt" timestamptz NOT NULL DEFAULT now(),
        "createdById" uuid,
        "updatedById" uuid,
        "schoolId" uuid NOT NULL,
        "name" character varying(100) NOT NULL,
        "description" character varying(255),
        "isSystemRole" boolean NOT NULL DEFAULT false,
        CONSTRAINT "PK_roles_id" PRIMARY KEY ("id"),
        CONSTRAINT "FK_roles_school" FOREIGN KEY ("schoolId") REFERENCES "schools"("id") ON DELETE CASCADE ON UPDATE NO ACTION,
        CONSTRAINT "UQ_roles_school_name" UNIQUE ("schoolId", "name")
      )
    `);

    await queryRunner.query(`
      CREATE TABLE "role_permissions" (
        "roleId" uuid NOT NULL,
        "permissionId" uuid NOT NULL,
        CONSTRAINT "PK_role_permissions" PRIMARY KEY ("roleId", "permissionId"),
        CONSTRAINT "FK_rp_role" FOREIGN KEY ("roleId") REFERENCES "roles"("id") ON DELETE CASCADE ON UPDATE NO ACTION,
        CONSTRAINT "FK_rp_permission" FOREIGN KEY ("permissionId") REFERENCES "permissions"("id") ON DELETE CASCADE ON UPDATE NO ACTION
      )
    `);

    await queryRunner.query(`
      CREATE TABLE "users" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "status" character varying(20) NOT NULL DEFAULT 'PENDING',
        "createdAt" timestamptz NOT NULL DEFAULT now(),
        "updatedAt" timestamptz NOT NULL DEFAULT now(),
        "createdById" uuid,
        "updatedById" uuid,
        "schoolId" uuid NOT NULL,
        "roleId" uuid NOT NULL,
        "email" character varying(255) NOT NULL,
        "passwordHash" character varying(255) NOT NULL,
        "firstName" character varying(100) NOT NULL,
        "lastName" character varying(100) NOT NULL,
        "phoneNumber" character varying(30),
        CONSTRAINT "PK_users_id" PRIMARY KEY ("id"),
        CONSTRAINT "UQ_users_email" UNIQUE ("email"),
        CONSTRAINT "FK_users_school" FOREIGN KEY ("schoolId") REFERENCES "schools"("id") ON DELETE CASCADE ON UPDATE NO ACTION,
        CONSTRAINT "FK_users_role" FOREIGN KEY ("roleId") REFERENCES "roles"("id") ON DELETE RESTRICT ON UPDATE NO ACTION
      )
    `);

    await queryRunner.query(`
      CREATE TABLE "staff_profiles" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "status" character varying(20) NOT NULL DEFAULT 'PENDING',
        "createdAt" timestamptz NOT NULL DEFAULT now(),
        "updatedAt" timestamptz NOT NULL DEFAULT now(),
        "createdById" uuid,
        "updatedById" uuid,
        "userId" uuid NOT NULL,
        "employeeId" character varying(50),
        "department" character varying(100),
        "designation" character varying(100),
        "qualifications" character varying(255),
        "joiningDate" date,
        "salaryGrade" character varying(50),
        CONSTRAINT "PK_staff_profiles_id" PRIMARY KEY ("id"),
        CONSTRAINT "UQ_staff_profiles_userId" UNIQUE ("userId"),
        CONSTRAINT "FK_staff_profiles_user" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE NO ACTION
      )
    `);

    await queryRunner.query(`
      CREATE TABLE "parent_profiles" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "status" character varying(20) NOT NULL DEFAULT 'PENDING',
        "createdAt" timestamptz NOT NULL DEFAULT now(),
        "updatedAt" timestamptz NOT NULL DEFAULT now(),
        "createdById" uuid,
        "updatedById" uuid,
        "userId" uuid NOT NULL,
        "occupation" character varying(100),
        "homeAddress" character varying(255),
        "nationalId" character varying(50),
        CONSTRAINT "PK_parent_profiles_id" PRIMARY KEY ("id"),
        CONSTRAINT "UQ_parent_profiles_userId" UNIQUE ("userId"),
        CONSTRAINT "FK_parent_profiles_user" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE NO ACTION
      )
    `);

    await queryRunner.query(`
      CREATE TABLE "students" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "status" character varying(20) NOT NULL DEFAULT 'PENDING',
        "createdAt" timestamptz NOT NULL DEFAULT now(),
        "updatedAt" timestamptz NOT NULL DEFAULT now(),
        "createdById" uuid,
        "updatedById" uuid,
        "schoolId" uuid NOT NULL,
        "firstName" character varying(100) NOT NULL,
        "lastName" character varying(100) NOT NULL,
        "admissionNumber" character varying(50) NOT NULL,
        "dateOfBirth" date NOT NULL,
        "gender" character varying(20),
        "enrollmentDate" date,
        CONSTRAINT "PK_students_id" PRIMARY KEY ("id"),
        CONSTRAINT "UQ_students_school_admissionNumber" UNIQUE ("schoolId", "admissionNumber"),
        CONSTRAINT "FK_students_school" FOREIGN KEY ("schoolId") REFERENCES "schools"("id") ON DELETE CASCADE ON UPDATE NO ACTION
      )
    `);

    await queryRunner.query(`
      CREATE TABLE "parent_students" (
        "parentProfileId" uuid NOT NULL,
        "studentId" uuid NOT NULL,
        CONSTRAINT "PK_parent_students" PRIMARY KEY ("parentProfileId", "studentId"),
        CONSTRAINT "FK_parent_students_parent" FOREIGN KEY ("parentProfileId") REFERENCES "parent_profiles"("id") ON DELETE CASCADE ON UPDATE NO ACTION,
        CONSTRAINT "FK_parent_students_student" FOREIGN KEY ("studentId") REFERENCES "students"("id") ON DELETE CASCADE ON UPDATE NO ACTION
      )
    `);

    await queryRunner.query(
      `CREATE TYPE "invite_codes_profiletype_enum" AS ENUM ('STAFF', 'PARENT')`,
    );

    await queryRunner.query(`
      CREATE TABLE "invite_codes" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "status" character varying(20) NOT NULL DEFAULT 'PENDING',
        "createdAt" timestamptz NOT NULL DEFAULT now(),
        "updatedAt" timestamptz NOT NULL DEFAULT now(),
        "createdById" uuid,
        "updatedById" uuid,
        "schoolId" uuid NOT NULL,
        "roleId" uuid NOT NULL,
        "code" character varying(20) NOT NULL,
        "profileType" "invite_codes_profiletype_enum" NOT NULL,
        "linkedStudentId" uuid,
        "maxUses" integer NOT NULL DEFAULT 1,
        "usesCount" integer NOT NULL DEFAULT 0,
        "expiresAt" timestamptz,
        CONSTRAINT "PK_invite_codes_id" PRIMARY KEY ("id"),
        CONSTRAINT "UQ_invite_codes_code" UNIQUE ("code"),
        CONSTRAINT "FK_invite_codes_school" FOREIGN KEY ("schoolId") REFERENCES "schools"("id") ON DELETE CASCADE ON UPDATE NO ACTION,
        CONSTRAINT "FK_invite_codes_role" FOREIGN KEY ("roleId") REFERENCES "roles"("id") ON DELETE RESTRICT ON UPDATE NO ACTION,
        CONSTRAINT "FK_invite_codes_linked_student" FOREIGN KEY ("linkedStudentId") REFERENCES "students"("id") ON DELETE SET NULL ON UPDATE NO ACTION
      )
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS "invite_codes"`);
    await queryRunner.query(
      `DROP TYPE IF EXISTS "invite_codes_profiletype_enum"`,
    );
    await queryRunner.query(`DROP TABLE IF EXISTS "parent_students"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "students"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "parent_profiles"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "staff_profiles"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "users"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "role_permissions"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "roles"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "permissions"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "schools"`);
  }
}
