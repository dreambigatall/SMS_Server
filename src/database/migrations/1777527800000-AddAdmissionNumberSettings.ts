import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddAdmissionNumberSettings1777527800000
  implements MigrationInterface
{
  name = 'AddAdmissionNumberSettings1777527800000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "admission_number_settings" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "status" varchar(20) NOT NULL DEFAULT 'ACTIVE',
        "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        "updatedAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        "deletedAt" TIMESTAMP WITH TIME ZONE,
        "createdById" uuid,
        "updatedById" uuid,
        "schoolId" uuid NOT NULL,
        "prefix" varchar(20) NOT NULL DEFAULT 'ADM',
        "separator" varchar(3) NOT NULL DEFAULT '-',
        "yearMode" varchar(20) NOT NULL DEFAULT 'CALENDAR_YEAR',
        "sequencePadding" integer NOT NULL DEFAULT 4,
        "resetPolicy" varchar(20) NOT NULL DEFAULT 'CALENDAR_YEAR',
        "nextSequence" integer NOT NULL DEFAULT 1,
        "lastResetKey" varchar(100),
        CONSTRAINT "PK_admission_number_settings" PRIMARY KEY ("id"),
        CONSTRAINT "UQ_admission_number_settings_school" UNIQUE ("schoolId"),
        CONSTRAINT "FK_admission_number_settings_school" FOREIGN KEY ("schoolId") REFERENCES "schools"("id") ON DELETE CASCADE ON UPDATE NO ACTION
      )
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS "admission_number_settings"`);
  }
}
