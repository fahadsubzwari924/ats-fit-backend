import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Page count of a generation's stored PDF (J9 "Change template"): saved
 * when the PDF is re-rendered, so the client can show "2 pages" without
 * downloading it. Null for PDFs rendered before.
 */
export class AddPageCountToResumeGenerations1816600000000 implements MigrationInterface {
  name = 'AddPageCountToResumeGenerations1816600000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "resume_generations" ADD COLUMN IF NOT EXISTS "page_count" integer`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "resume_generations" DROP COLUMN IF EXISTS "page_count"`,
    );
  }
}
