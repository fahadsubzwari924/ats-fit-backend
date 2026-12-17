import { MigrationInterface, QueryRunner } from 'typeorm';

const EXTRACT_RESUME_FK = 'FK_extracted_resume_contents_resume_id';
const EXTRACT_RESUME_INDEX = 'IDX_extracted_resume_contents_resume_id';

/**
 * Pairs each extract with the uploaded file it was read from.
 *
 * Pairing rule for existing rows (no link was stored before): an extract is
 * always created right after its file row (upload saves the file first;
 * replace commits the new file row, then creates the extract). So:
 *
 *  1. For each unlinked extract, take the same user's `user_resumes` row
 *     created closest before (or at) the extract's `created_at`.
 *  2. If several extracts pick the same file, only the earliest of them
 *     gets it: one file belongs to at most one extract. The others stay
 *     NULL (restore falls back to its old pairing for them and logs it).
 *  3. A file that is already linked is never linked again.
 *
 * Only NULL rows are written, so running it twice changes nothing.
 */
const BACKFILL_EXTRACT_RESUME_ID_SQL = `
  WITH nearest_file AS (
    SELECT DISTINCT ON (e.id)
      e.id AS extract_id,
      e.created_at AS extract_created_at,
      r.id AS resume_id
    FROM extracted_resume_contents e
    JOIN user_resumes r
      ON r.user_id = e.user_id
     AND r."createdAt" <= e.created_at
    WHERE e.resume_id IS NULL
    ORDER BY e.id, r."createdAt" DESC
  ),
  one_extract_per_file AS (
    SELECT DISTINCT ON (resume_id) extract_id, resume_id
    FROM nearest_file
    ORDER BY resume_id, extract_created_at ASC
  )
  UPDATE extracted_resume_contents e
  SET resume_id = pair.resume_id
  FROM one_extract_per_file pair
  WHERE e.id = pair.extract_id
    AND e.resume_id IS NULL
    AND NOT EXISTS (
      SELECT 1 FROM extracted_resume_contents linked
      WHERE linked.resume_id = pair.resume_id
    )
`;

export class AddResumeIdToExtractedResumeContents1816100000000 implements MigrationInterface {
  name = 'AddResumeIdToExtractedResumeContents1816100000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "extracted_resume_contents"
        ADD COLUMN IF NOT EXISTS "resume_id" uuid NULL
    `);
    await queryRunner.query(`
      ALTER TABLE "extracted_resume_contents"
        ADD CONSTRAINT "${EXTRACT_RESUME_FK}"
        FOREIGN KEY ("resume_id") REFERENCES "user_resumes"("id")
        ON DELETE SET NULL
    `);
    await queryRunner.query(`
      CREATE INDEX IF NOT EXISTS "${EXTRACT_RESUME_INDEX}"
        ON "extracted_resume_contents" ("resume_id")
    `);
    await queryRunner.query(BACKFILL_EXTRACT_RESUME_ID_SQL);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP INDEX IF EXISTS "${EXTRACT_RESUME_INDEX}"`);
    await queryRunner.query(`
      ALTER TABLE "extracted_resume_contents"
        DROP CONSTRAINT IF EXISTS "${EXTRACT_RESUME_FK}"
    `);
    await queryRunner.query(`
      ALTER TABLE "extracted_resume_contents" DROP COLUMN IF EXISTS "resume_id"
    `);
  }
}
