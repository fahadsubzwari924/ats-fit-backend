import { MigrationInterface, QueryRunner } from 'typeorm';

const GENERATION_JOB_FK = 'FK_resume_generations_job_application_id';
const GENERATION_JOB_INDEX = 'IDX_resume_generations_job_application_created';
const BATCH_JOB_APPLICATION_FK = 'FK_batch_tailoring_jobs_job_application_id';

/**
 * J1: a job (a `job_applications` row) exists before tailoring.
 *
 *  - `job_applications.fit_result` / `fit_checked_at`: the saved fit check.
 *  - `job_applications.archived_at`: reserved for archive (T2).
 *  - `resume_generations.job_application_id`: every generation made for a
 *    job. `job_applications.resume_generation_id` stays as "latest".
 *  - `batch_tailoring_jobs.job_application_id`: carries the job through a
 *    batch run, including manual retries that rebuild the queue payload
 *    from the row.
 *  - `application_source` gains `job_page`. Postgres cannot drop an enum
 *    value, so `down` leaves it in place (harmless).
 */
export class AddJobFitAndGenerationJobLink1816000000000 implements MigrationInterface {
  name = 'AddJobFitAndGenerationJobLink1816000000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "job_applications"
        ADD COLUMN IF NOT EXISTS "fit_result" jsonb NULL,
        ADD COLUMN IF NOT EXISTS "fit_checked_at" timestamptz NULL,
        ADD COLUMN IF NOT EXISTS "archived_at" timestamptz NULL
    `);

    await queryRunner.query(`
      ALTER TABLE "resume_generations"
        ADD COLUMN IF NOT EXISTS "job_application_id" uuid NULL
    `);
    await queryRunner.query(`
      ALTER TABLE "resume_generations"
        ADD CONSTRAINT "${GENERATION_JOB_FK}"
        FOREIGN KEY ("job_application_id") REFERENCES "job_applications"("id")
        ON DELETE SET NULL
    `);
    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS "${GENERATION_JOB_INDEX}"
        ON "resume_generations" ("job_application_id", "created_at")
    `);

    await queryRunner.query(`
      ALTER TABLE "batch_tailoring_jobs"
        ADD COLUMN IF NOT EXISTS "job_application_id" uuid NULL
    `);
    await queryRunner.query(`
      ALTER TABLE "batch_tailoring_jobs"
        ADD CONSTRAINT "${BATCH_JOB_APPLICATION_FK}"
        FOREIGN KEY ("job_application_id") REFERENCES "job_applications"("id")
        ON DELETE SET NULL
    `);

    await queryRunner.query(
      `ALTER TYPE "public"."job_applications_application_source_enum" ADD VALUE IF NOT EXISTS 'job_page'`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "batch_tailoring_jobs" DROP CONSTRAINT IF EXISTS "${BATCH_JOB_APPLICATION_FK}"`,
    );
    await queryRunner.query(
      `ALTER TABLE "batch_tailoring_jobs" DROP COLUMN IF EXISTS "job_application_id"`,
    );
    await queryRunner.query(`DROP INDEX IF EXISTS "${GENERATION_JOB_INDEX}"`);
    await queryRunner.query(
      `ALTER TABLE "resume_generations" DROP CONSTRAINT IF EXISTS "${GENERATION_JOB_FK}"`,
    );
    await queryRunner.query(
      `ALTER TABLE "resume_generations" DROP COLUMN IF EXISTS "job_application_id"`,
    );
    await queryRunner.query(`
      ALTER TABLE "job_applications"
        DROP COLUMN IF EXISTS "archived_at",
        DROP COLUMN IF EXISTS "fit_checked_at",
        DROP COLUMN IF EXISTS "fit_result"
    `);
    // 'job_page' stays in job_applications_application_source_enum:
    // Postgres has no DROP VALUE for enums.
  }
}
