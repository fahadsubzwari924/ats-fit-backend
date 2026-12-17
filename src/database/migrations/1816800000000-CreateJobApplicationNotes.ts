import { MigrationInterface, QueryRunner } from 'typeorm';

const NOTES_FK = 'FK_job_application_notes_job_application_id';
const NOTES_INDEX = 'IDX_job_application_notes_job_created';
const BODY_LENGTH_CHECK = 'CHK_job_application_notes_body_length';
const NOTE_BODY_MAX_LENGTH = 5000;

/**
 * T4: notes become a dated list.
 *
 *  - `job_application_notes` (body 1–5000 chars, cascade with the job).
 *  - Each non-blank `job_applications.notes` becomes one note, dated with
 *    the job's `updated_at` (the latest moment it could have been written),
 *    then the column is emptied: notes have one home and the old column
 *    can't drift. The column stays (never written) so `down` can refill it.
 */
export class CreateJobApplicationNotes1816800000000 implements MigrationInterface {
  name = 'CreateJobApplicationNotes1816800000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "job_application_notes" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "job_application_id" uuid NOT NULL,
        "user_id" uuid NOT NULL,
        "body" text NOT NULL,
        "created_at" timestamptz NOT NULL DEFAULT now(),
        "updated_at" timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT "PK_job_application_notes" PRIMARY KEY ("id"),
        CONSTRAINT "${BODY_LENGTH_CHECK}"
          CHECK (char_length("body") BETWEEN 1 AND ${NOTE_BODY_MAX_LENGTH}),
        CONSTRAINT "${NOTES_FK}" FOREIGN KEY ("job_application_id")
          REFERENCES "job_applications"("id") ON DELETE CASCADE
      )
    `);
    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS "${NOTES_INDEX}"
        ON "job_application_notes" ("job_application_id", "created_at")
    `);
    await queryRunner.query(`
      INSERT INTO "job_application_notes"
        ("job_application_id", "user_id", "body", "created_at", "updated_at")
      SELECT ja."id", ja."user_id",
             LEFT(btrim(ja."notes"), ${NOTE_BODY_MAX_LENGTH}),
             ja."updated_at", ja."updated_at"
        FROM "job_applications" ja
       WHERE ja."user_id" IS NOT NULL
         AND ja."notes" IS NOT NULL
         AND btrim(ja."notes") <> ''
    `);
    await queryRunner.query(
      `UPDATE "job_applications" SET "notes" = NULL WHERE "notes" IS NOT NULL`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      UPDATE "job_applications" ja
         SET "notes" = merged."body"
        FROM (
          SELECT "job_application_id",
                 string_agg("body", E'\\n\\n' ORDER BY "created_at") AS "body"
            FROM "job_application_notes"
           GROUP BY "job_application_id"
        ) merged
       WHERE merged."job_application_id" = ja."id"
    `);
    await queryRunner.query(`DROP TABLE IF EXISTS "job_application_notes"`);
  }
}
