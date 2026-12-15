import { Logger } from '@nestjs/common';
import { MigrationInterface, QueryRunner } from 'typeorm';

const UNIQUE_INDEX = 'UQ_users_email_lower';
const LOOKUP_INDEX = 'IDX_users_email_lower';

/**
 * Email addresses are case-insensitive (item 0.2). New sign-ups are stored
 * lower-cased and every lookup compares `LOWER(email) = :email`.
 *
 * This migration never breaks a deploy:
 *   - No users share an email ignoring case → unique index on LOWER(email).
 *     It enforces the rule in the database and serves the lookups.
 *   - Duplicates exist → logs a warning and adds a plain (non-unique) index
 *     on LOWER(email) so lookups stay fast. Resolve the duplicates by hand,
 *     then add the unique index in a new migration.
 *   - A duplicate is inserted between the check and the build → the
 *     unique_violation is caught and the plain index is built instead.
 *
 * Find the duplicates with:
 *
 *   SELECT LOWER(email) AS email, COUNT(*)
 *   FROM users GROUP BY LOWER(email) HAVING COUNT(*) > 1;
 *
 * The existing case-sensitive unique constraint on `email` is kept.
 */
export class AddCaseInsensitiveUserEmailIndex1815900000000 implements MigrationInterface {
  name = 'AddCaseInsensitiveUserEmailIndex1815900000000';

  private readonly logger = new Logger(
    AddCaseInsensitiveUserEmailIndex1815900000000.name,
  );

  public async up(queryRunner: QueryRunner): Promise<void> {
    const duplicateGroups =
      await this.countCaseInsensitiveDuplicates(queryRunner);

    if (duplicateGroups > 0) {
      this.logger.warn(
        `Skipping unique index ${UNIQUE_INDEX}: ${duplicateGroups} email(s) are shared by more than one user ignoring case. ` +
          `Adding non-unique ${LOOKUP_INDEX} instead. Resolve the duplicates, then add the unique index in a new migration.`,
      );
      await queryRunner.query(this.createLookupIndexSql());
      return;
    }

    await queryRunner.query(`
      DO $$
      BEGIN
        CREATE UNIQUE INDEX IF NOT EXISTS "${UNIQUE_INDEX}"
          ON "users" (LOWER("email"));
      EXCEPTION WHEN unique_violation THEN
        RAISE WARNING 'Skipping unique index ${UNIQUE_INDEX}: case-insensitive duplicate emails appeared during the build';
        ${this.createLookupIndexSql()};
      END
      $$;
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP INDEX IF EXISTS "${UNIQUE_INDEX}"`);
    await queryRunner.query(`DROP INDEX IF EXISTS "${LOOKUP_INDEX}"`);
  }

  private async countCaseInsensitiveDuplicates(
    queryRunner: QueryRunner,
  ): Promise<number> {
    const rows: { duplicate_groups: string }[] = await queryRunner.query(`
      SELECT COUNT(*) AS duplicate_groups FROM (
        SELECT 1 FROM "users" GROUP BY LOWER("email") HAVING COUNT(*) > 1
      ) AS duplicates
    `);
    return Number(rows[0]?.duplicate_groups ?? 0);
  }

  private createLookupIndexSql(): string {
    return `CREATE INDEX IF NOT EXISTS "${LOOKUP_INDEX}"
          ON "users" (LOWER("email"))`;
  }
}
