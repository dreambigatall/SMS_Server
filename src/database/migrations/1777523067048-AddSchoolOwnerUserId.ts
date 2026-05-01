import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddSchoolOwnerUserId1777523067048 implements MigrationInterface {
  name = 'AddSchoolOwnerUserId1777523067048';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "schools" ADD COLUMN "ownerUserId" uuid`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_schools_ownerUserId" ON "schools" ("ownerUserId")`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP INDEX IF EXISTS "IDX_schools_ownerUserId"`);
    await queryRunner.query(`ALTER TABLE "schools" DROP COLUMN "ownerUserId"`);
  }
}
