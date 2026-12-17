import { MigrationInterface, QueryRunner } from 'typeorm';

const OPEN_JOBS_INDEX = 'IDX_batch_tailoring_jobs_open_stage_started';

/**
 * J4: tailoring as a background run with real stages.
 *
 *  - `batch_tailoring_jobs.stage`: the named pipeline step the job is in
 *    (`reading_job` → `rewriting` → `building_pdf` → `saving`);
 *    NULL while queued and for rows from before this change.
 *  - `batch_tailoring_jobs.stage_started_at`: when the current step (or the
 *    wait in the queue) began. Defaults to now so the stuck-job sweep has a
 *    clock for every row, old ones included.
 *  - `batch_tailoring_jobs.change_counts`: keywords / sections / bullets
 *    changed, from the generation's list of changes, stored when the job
 *    finishes so the run matches the generation detail (KB 2).
 *  - `batch_tailoring_runs.dismissed_at`: hidden from the jobs tray.
 *  - `batch_tailoring_runs.acknowledged_low_fit`: the user accepted the
 *    low-fit warning for this run, so a manual retry doesn't stop on it.
 *  - `batch_tailoring_runs.batch_credit`: `none` | `charged` | `refunded`,
 *    so the Pro batch-run credit is given back once when a run ends with no
 *    finished job, and taken again once if a retry then finishes one.
 *  - A partial index over unfinished jobs keeps the sweep cheap.
 */
export class AddTailoringRunStages1816500000000 implements MigrationInterface {
  name = 'AddTailoringRunStages1816500000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "batch_tailoring_jobs"
        ADD COLUMN IF NOT EXISTS "stage" varchar(20) NULL,
        ADD COLUMN IF NOT EXISTS "stage_started_at" timestamptz NOT NULL DEFAULT now(),
        ADD COLUMN IF NOT EXISTS "change_counts" jsonb NULL
    `);
    await queryRunner.query(`
      ALTER TABLE "batch_tailoring_runs"
        ADD COLUMN IF NOT EXISTS "dismissed_at" timestamptz NULL,
        ADD COLUMN IF NOT EXISTS "acknowledged_low_fit" boolean NOT NULL DEFAULT false,
        ADD COLUMN IF NOT EXISTS "batch_credit" varchar(10) NOT NULL DEFAULT 'none'
    `);
    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS "${OPEN_JOBS_INDEX}"
        ON "batch_tailoring_jobs" ("stage_started_at")
        WHERE "state" NOT IN ('completed', 'failed', 'cancelled')
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP INDEX IF EXISTS "${OPEN_JOBS_INDEX}"`);
    await queryRunner.query(`
      ALTER TABLE "batch_tailoring_runs"
        DROP COLUMN IF EXISTS "batch_credit",
        DROP COLUMN IF EXISTS "acknowledged_low_fit",
        DROP COLUMN IF EXISTS "dismissed_at"
    `);
    await queryRunner.query(`
      ALTER TABLE "batch_tailoring_jobs"
        DROP COLUMN IF EXISTS "change_counts",
        DROP COLUMN IF EXISTS "stage_started_at",
        DROP COLUMN IF EXISTS "stage"
    `);
  }
}
