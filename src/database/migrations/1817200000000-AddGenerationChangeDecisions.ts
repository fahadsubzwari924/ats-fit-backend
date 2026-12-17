import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * J6: accept / revert / edit per change. `tailored_content` and `pdf_s3_key`
 * stay the AI's version; the user's decisions and the PDF built from them
 * live next to them, with the match score of the user's version (null
 * without one). `decisions_version` backs optimistic concurrency.
 */
export class AddGenerationChangeDecisions1817200000000 implements MigrationInterface {
  name = 'AddGenerationChangeDecisions1817200000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "resume_generations"
        ADD COLUMN IF NOT EXISTS "change_decisions" jsonb NULL,
        ADD COLUMN IF NOT EXISTS "effective_pdf_s3_key" character varying(500) NULL,
        ADD COLUMN IF NOT EXISTS "effective_page_count" integer NULL,
        ADD COLUMN IF NOT EXISTS "decisions_version" integer NOT NULL DEFAULT 0,
        ADD COLUMN IF NOT EXISTS "effective_match_score_after" double precision NULL
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "resume_generations"
        DROP COLUMN IF EXISTS "effective_match_score_after",
        DROP COLUMN IF EXISTS "decisions_version",
        DROP COLUMN IF EXISTS "effective_page_count",
        DROP COLUMN IF EXISTS "effective_pdf_s3_key",
        DROP COLUMN IF EXISTS "change_decisions"
    `);
  }
}
