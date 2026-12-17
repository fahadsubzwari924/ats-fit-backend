import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * O7 question extras.
 * - `tailoring_questions.example_answer`: a short sample answer the Numbers
 *   screen shows as the input placeholder (null for questions made before).
 * - `tailoring_questions.is_skipped`: a skip is no longer an answer. Until
 *   now a skip was stored as `user_response IS NULL AND is_answered`; those
 *   rows become `is_skipped = true, is_answered = false`.
 * - `extracted_resume_contents.questions_status` (`ok | failed |
 *   none_needed`): tells "nothing to improve" from "question generation
 *   failed". Reads that already have questions are `ok`; the rest stay null
 *   (unknown: the old code did not record why there were none).
 */
export class AddQuestionExtrasToTailoringQuestions1817300000000 implements MigrationInterface {
  name = 'AddQuestionExtrasToTailoringQuestions1817300000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "tailoring_questions"
        ADD COLUMN IF NOT EXISTS "example_answer" text NULL,
        ADD COLUMN IF NOT EXISTS "is_skipped" boolean NOT NULL DEFAULT false
    `);
    await queryRunner.query(`
      UPDATE "tailoring_questions"
         SET "is_skipped" = true, "is_answered" = false
       WHERE "user_response" IS NULL AND "is_answered" = true
    `);
    await queryRunner.query(`
      ALTER TABLE "extracted_resume_contents"
        ADD COLUMN IF NOT EXISTS "questions_status" varchar(20) NULL
    `);
    await queryRunner.query(`
      UPDATE "extracted_resume_contents" e
         SET "questions_status" = 'ok'
       WHERE EXISTS (
         SELECT 1 FROM "tailoring_questions" q
          WHERE q."extracted_resume_content_id" = e."id"
       )
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "extracted_resume_contents"
        DROP COLUMN IF EXISTS "questions_status"
    `);
    await queryRunner.query(`
      UPDATE "tailoring_questions"
         SET "is_answered" = true, "user_response" = NULL
       WHERE "is_skipped" = true
    `);
    await queryRunner.query(`
      ALTER TABLE "tailoring_questions"
        DROP COLUMN IF EXISTS "is_skipped",
        DROP COLUMN IF EXISTS "example_answer"
    `);
  }
}
