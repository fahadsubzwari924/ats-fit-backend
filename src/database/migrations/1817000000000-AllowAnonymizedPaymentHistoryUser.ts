import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * TODO 10 (delete account): `payment_history.user_id` becomes nullable.
 *
 * Deleting an account keeps its payment rows for the revenue trail but
 * anonymises them (`docs/specs/gdpr-readiness.md` §4: "`user_id`: null or
 * tombstone"). The FK to `users` stays (NO ACTION), so a row that still
 * points at a user keeps blocking that user's plain `DELETE`; only
 * `UserErasureService` clears it, in the same transaction that deletes the
 * user.
 *
 * `down()` refuses while any anonymised row exists: there is no user to put
 * back, and dropping those rows would lose the revenue trail.
 */
export class AllowAnonymizedPaymentHistoryUser1817000000000 implements MigrationInterface {
  name = 'AllowAnonymizedPaymentHistoryUser1817000000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "payment_history" ALTER COLUMN "user_id" DROP NOT NULL`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    const rows: { count: string }[] = await queryRunner.query(
      `SELECT count(*)::text AS count FROM "payment_history" WHERE "user_id" IS NULL`,
    );
    if (Number(rows[0]?.count ?? 0) > 0) {
      throw new Error(
        'payment_history has anonymised rows (user_id IS NULL) from deleted accounts; refusing to restore NOT NULL.',
      );
    }
    await queryRunner.query(
      `ALTER TABLE "payment_history" ALTER COLUMN "user_id" SET NOT NULL`,
    );
  }
}
