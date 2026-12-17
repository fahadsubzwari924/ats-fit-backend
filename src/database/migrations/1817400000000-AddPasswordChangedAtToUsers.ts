import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * TODO 11: when the password last changed. `JwtStrategy` rejects tokens
 * issued before it, so a password reset signs out every other device.
 * NULL for accounts whose password never changed (no token is rejected).
 */
export class AddPasswordChangedAtToUsers1817400000000 implements MigrationInterface {
  name = 'AddPasswordChangedAtToUsers1817400000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "users"
        ADD COLUMN IF NOT EXISTS "password_changed_at" timestamptz NULL
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "users"
        DROP COLUMN IF EXISTS "password_changed_at"
    `);
  }
}
