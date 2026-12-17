import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * R3 / R4: facts read from the uploaded file itself.
 * - `content_hash`: SHA-256 of the file bytes, so replacing (or changing the
 *   onboarding file) with the very same file is refused (SAME_FILE_AS_ACTIVE).
 * - `page_count`: pages of the PDF, shown as "1 page" on the paper and in
 *   Past resumes.
 * Older rows stay null: the files are not re-read to backfill them.
 */
export class AddContentHashAndPageCountToUserResumes1817300000002 implements MigrationInterface {
  name = 'AddContentHashAndPageCountToUserResumes1817300000002';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "user_resumes"
        ADD COLUMN IF NOT EXISTS "content_hash" varchar(64) NULL,
        ADD COLUMN IF NOT EXISTS "page_count" int NULL
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "user_resumes"
        DROP COLUMN IF EXISTS "page_count",
        DROP COLUMN IF EXISTS "content_hash"
    `);
  }
}
