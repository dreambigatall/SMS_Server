import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * BaseEntity uses @DeleteDateColumn(); Phase0Init tables omitted deletedAt.
 */
export class AddDeletedAtColumns1777524000000 implements MigrationInterface {
  name = 'AddDeletedAtColumns1777524000000';

  private readonly tables = [
    'schools',
    'permissions',
    'roles',
    'users',
    'staff_profiles',
    'parent_profiles',
    'students',
    'invite_codes',
  ] as const;

  public async up(queryRunner: QueryRunner): Promise<void> {
    for (const table of this.tables) {
      await queryRunner.query(
        `ALTER TABLE "${table}" ADD COLUMN "deletedAt" timestamptz`,
      );
    }
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    for (const table of [...this.tables].reverse()) {
      await queryRunner.query(
        `ALTER TABLE "${table}" DROP COLUMN "deletedAt"`,
      );
    }
  }
}
