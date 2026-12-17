import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * TODO 12: a new reset request no longer deletes the user's older tokens.
 * It sets `replaced_at` on them instead, so they still count toward the
 * "3 per 15 minutes" limit but can't be used (only the newest link works).
 * The IP index backs the per-IP limit; the expiry index backs the daily purge.
 */
export class AddReplacedAtToPasswordResetTokens1817100000000 implements MigrationInterface {
  name = 'AddReplacedAtToPasswordResetTokens1817100000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "password_reset_tokens"
        ADD COLUMN IF NOT EXISTS "replaced_at" timestamptz NULL
    `);
    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS "IDX_password_reset_tokens_user_created"
        ON "password_reset_tokens" ("user_id", "created_at")
    `);
    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS "IDX_password_reset_tokens_ip_created"
        ON "password_reset_tokens" ("ip_address", "created_at")
    `);
    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS "IDX_password_reset_tokens_expires_at"
        ON "password_reset_tokens" ("expires_at")
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `DROP INDEX IF EXISTS "IDX_password_reset_tokens_expires_at"`,
    );
    await queryRunner.query(
      `DROP INDEX IF EXISTS "IDX_password_reset_tokens_ip_created"`,
    );
    await queryRunner.query(
      `DROP INDEX IF EXISTS "IDX_password_reset_tokens_user_created"`,
    );
    await queryRunner.query(`
      ALTER TABLE "password_reset_tokens"
        DROP COLUMN IF EXISTS "replaced_at"
    `);
  }
}
