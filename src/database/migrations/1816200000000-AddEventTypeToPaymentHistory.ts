import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * S5: `payment_history.event_type varchar NULL` + index, so the payments
 * list and `GET /subscriptions/me` can pick charges, failures and refunds
 * without reading the stored gateway JSON.
 *
 * Holds the gateway's own event name. Backfill sources, by row shape:
 * - Creem rows (every row written since the Creem migration) store the raw
 *   envelope, whose event name is `payment_gateway_response ->> 'eventType'`
 *   (verified in `CreemWebhookParser`, which reads `envelope.eventType`).
 * - Older LemonSqueezy rows stored `{ meta: { event_name }, data }`, so
 *   `payment_gateway_response -> 'meta' ->> 'event_name'` is the fallback.
 * - Rows with neither stay NULL (they never show in the payments list).
 *
 * Also `event_occurred_at timestamptz NULL`: when the gateway created the
 * event (Creem envelope `created_at`, epoch ms), so the payments list and
 * `/subscriptions/me` order and date rows by when things happened, not by
 * when a (possibly retried or late) delivery arrived. Backfilled from the
 * stored envelope's numeric `created_at`; NULL otherwise (readers fall back
 * to `created_at`).
 *
 * Idempotent: `ADD COLUMN IF NOT EXISTS`, `CREATE INDEX IF NOT EXISTS`, and
 * the backfill only touches rows still NULL.
 */
export class AddEventTypeToPaymentHistory1816200000000 implements MigrationInterface {
  name = 'AddEventTypeToPaymentHistory1816200000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "payment_history" ADD COLUMN IF NOT EXISTS "event_type" character varying NULL`,
    );
    await queryRunner.query(
      `UPDATE "payment_history"
         SET "event_type" = COALESCE(
           NULLIF("payment_gateway_response" ->> 'eventType', ''),
           NULLIF("payment_gateway_response" -> 'meta' ->> 'event_name', '')
         )
       WHERE "event_type" IS NULL
         AND jsonb_typeof("payment_gateway_response") = 'object'`,
    );
    await queryRunner.query(
      `ALTER TABLE "payment_history" ADD COLUMN IF NOT EXISTS "event_occurred_at" TIMESTAMP WITH TIME ZONE NULL`,
    );
    await queryRunner.query(
      `UPDATE "payment_history"
         SET "event_occurred_at" = to_timestamp(
           ("payment_gateway_response" ->> 'created_at')::double precision / 1000
         )
       WHERE "event_occurred_at" IS NULL
         AND jsonb_typeof("payment_gateway_response") = 'object'
         AND jsonb_typeof("payment_gateway_response" -> 'created_at') = 'number'`,
    );
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_payment_history_user_event_type_created"
         ON "payment_history" ("user_id", "event_type", "created_at")`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `DROP INDEX IF EXISTS "IDX_payment_history_user_event_type_created"`,
    );
    await queryRunner.query(
      `ALTER TABLE "payment_history" DROP COLUMN IF EXISTS "event_occurred_at"`,
    );
    await queryRunner.query(
      `ALTER TABLE "payment_history" DROP COLUMN IF EXISTS "event_type"`,
    );
  }
}
