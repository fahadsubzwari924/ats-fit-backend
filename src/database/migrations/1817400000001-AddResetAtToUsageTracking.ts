import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * S9: upgrading to Pro used to delete this month's usage rows. It now sets
 * `reset_at` on them instead: the rows stay as history and only rows with
 * no `reset_at` count toward the month's credits.
 */
export class AddResetAtToUsageTracking1817400000001 implements MigrationInterface {
  name = 'AddResetAtToUsageTracking1817400000001';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "usage_tracking"
        ADD COLUMN IF NOT EXISTS "reset_at" timestamptz NULL
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    // Reset rows would count again once the column is gone, so drop them
    // first: that is what a reset did before this migration.
    await queryRunner.query(
      `DELETE FROM "usage_tracking" WHERE "reset_at" IS NOT NULL`,
    );
    await queryRunner.query(`
      ALTER TABLE "usage_tracking"
        DROP COLUMN IF EXISTS "reset_at"
    `);
  }
}
