import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddRefreshTokens1777528300000 implements MigrationInterface {
  name = 'AddRefreshTokens1777528300000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE "refresh_tokens" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "userId" uuid NOT NULL,
        "schoolId" uuid NOT NULL,
        "familyId" uuid NOT NULL,
        "tokenHash" character varying(64) NOT NULL,
        "expiresAt" timestamptz NOT NULL,
        "revokedAt" timestamptz,
        "revokedReason" character varying(30),
        "replacedByTokenId" uuid,
        "createdByIp" character varying(64),
        "userAgent" character varying(255),
        "createdAt" timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT "PK_refresh_tokens_id" PRIMARY KEY ("id"),
        CONSTRAINT "FK_refresh_tokens_user" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE NO ACTION
      )
    `);
    await queryRunner.query(`
      CREATE UNIQUE INDEX "UQ_refresh_tokens_token_hash"
      ON "refresh_tokens" ("tokenHash")
    `);
    await queryRunner.query(`
      CREATE INDEX "IDX_refresh_tokens_user" ON "refresh_tokens" ("userId")
    `);
    await queryRunner.query(`
      CREATE INDEX "IDX_refresh_tokens_family" ON "refresh_tokens" ("familyId")
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP INDEX IF EXISTS "IDX_refresh_tokens_family"`);
    await queryRunner.query(`DROP INDEX IF EXISTS "IDX_refresh_tokens_user"`);
    await queryRunner.query(
      `DROP INDEX IF EXISTS "UQ_refresh_tokens_token_hash"`,
    );
    await queryRunner.query(`DROP TABLE IF EXISTS "refresh_tokens"`);
  }
}
