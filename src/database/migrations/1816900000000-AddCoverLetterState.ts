import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Cover letter state (L1, L2, Q16):
 *
 *  - `cover_letter_edited`: the user's edit; `cover_letter` keeps the letter
 *    as written so "Undo my edits" needs no AI call.
 *  - `cover_letter_status` (none | writing | ready | failed) and
 *    `cover_letter_started_at`: a write in progress survives a reload, and a
 *    second click can't start (or pay for) a second write.
 *  - `cover_letter_generated_at`, `cover_letter_edited_at`,
 *    `cover_letter_version` (optimistic concurrency for PATCH),
 *    `cover_letter_downloaded_at` (first PDF download).
 *
 * Existing letters become `ready`, version 1, written at the generation's
 * `created_at` (the real write date wasn't stored; owner, 18 Dec 2026), so
 * they get the timeline's "Cover letter written" event. `created_at` is
 * zone-less, set by the database, so it is read in the session time zone.
 */
export class AddCoverLetterState1816900000000 implements MigrationInterface {
  name = 'AddCoverLetterState1816900000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "resume_generations"
        ADD COLUMN IF NOT EXISTS "cover_letter_edited" jsonb NULL,
        ADD COLUMN IF NOT EXISTS "cover_letter_status" varchar(16) NOT NULL DEFAULT 'none',
        ADD COLUMN IF NOT EXISTS "cover_letter_started_at" timestamptz NULL,
        ADD COLUMN IF NOT EXISTS "cover_letter_generated_at" timestamptz NULL,
        ADD COLUMN IF NOT EXISTS "cover_letter_edited_at" timestamptz NULL,
        ADD COLUMN IF NOT EXISTS "cover_letter_version" integer NOT NULL DEFAULT 0,
        ADD COLUMN IF NOT EXISTS "cover_letter_downloaded_at" timestamptz NULL
    `);
    await queryRunner.query(`
      ALTER TABLE "resume_generations"
        ADD CONSTRAINT "CHK_resume_generations_cover_letter_status"
        CHECK ("cover_letter_status" IN ('none', 'writing', 'ready', 'failed'))
    `);
    await queryRunner.query(`
      UPDATE "resume_generations"
         SET "cover_letter_status" = 'ready',
             "cover_letter_version" = 1,
             "cover_letter_generated_at" = "created_at"::timestamptz
       WHERE "cover_letter" IS NOT NULL
    `);
    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS "IDX_resume_generations_cover_letter_writing"
        ON "resume_generations" ("user_id")
        WHERE "cover_letter_status" = 'writing'
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `DROP INDEX IF EXISTS "IDX_resume_generations_cover_letter_writing"`,
    );
    await queryRunner.query(`
      ALTER TABLE "resume_generations"
        DROP CONSTRAINT IF EXISTS "CHK_resume_generations_cover_letter_status",
        DROP COLUMN IF EXISTS "cover_letter_downloaded_at",
        DROP COLUMN IF EXISTS "cover_letter_version",
        DROP COLUMN IF EXISTS "cover_letter_edited_at",
        DROP COLUMN IF EXISTS "cover_letter_generated_at",
        DROP COLUMN IF EXISTS "cover_letter_started_at",
        DROP COLUMN IF EXISTS "cover_letter_status",
        DROP COLUMN IF EXISTS "cover_letter_edited"
    `);
  }
}
