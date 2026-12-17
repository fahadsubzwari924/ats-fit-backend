import { MigrationInterface, QueryRunner } from 'typeorm';

const EVENTS_FK = 'FK_job_application_events_job_application_id';
const EVENTS_INDEX = 'IDX_job_application_events_job_occurred';
const TITLE_CHECK = 'CHK_job_application_events_title_length';
const NOTE_CHECK = 'CHK_job_application_events_note_length';

/**
 * T5 / Q14 "Add an update": dated free-text events on a job's timeline
 * (title 1–200 chars, optional note up to 5000), deleted with the job.
 */
export class CreateJobApplicationEvents1816800000002 implements MigrationInterface {
  name = 'CreateJobApplicationEvents1816800000002';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "job_application_events" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "job_application_id" uuid NOT NULL,
        "user_id" uuid NOT NULL,
        "title" character varying(200) NOT NULL,
        "note" text NULL,
        "occurred_at" timestamptz NOT NULL,
        "created_at" timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT "PK_job_application_events" PRIMARY KEY ("id"),
        CONSTRAINT "${TITLE_CHECK}" CHECK (char_length("title") >= 1),
        CONSTRAINT "${NOTE_CHECK}"
          CHECK ("note" IS NULL OR char_length("note") <= 5000),
        CONSTRAINT "${EVENTS_FK}" FOREIGN KEY ("job_application_id")
          REFERENCES "job_applications"("id") ON DELETE CASCADE
      )
    `);
    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS "${EVENTS_INDEX}"
        ON "job_application_events" ("job_application_id", "occurred_at")
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS "job_application_events"`);
  }
}
