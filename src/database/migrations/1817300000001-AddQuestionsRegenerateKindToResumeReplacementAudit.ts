import { MigrationInterface, QueryRunner } from 'typeorm';

const KIND_TYPE = 'resume_replacement_kind';
const KIND = 'questions_regenerate';
const KINDS_BEFORE = [
  'replacement',
  'restore',
  'onboarding_upload',
  'onboarding_change',
  'reading_retry',
];

/**
 * O7: each `POST /resume-tailoring/profile-questions/regenerate` is a
 * `questions_regenerate` row in resume_replacement_audit, so the 3-per-UTC-day
 * cap is counted the same way as the read retry cap.
 */
export class AddQuestionsRegenerateKindToResumeReplacementAudit1817300000001 implements MigrationInterface {
  name = 'AddQuestionsRegenerateKindToResumeReplacementAudit1817300000001';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TYPE "${KIND_TYPE}" ADD VALUE IF NOT EXISTS '${KIND}'`,
    );
  }

  /** Postgres can't drop enum values: rebuild the type without it. */
  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `DELETE FROM "resume_replacement_audit" WHERE "kind"::text = $1`,
      [KIND],
    );
    await queryRunner.query(
      `ALTER TABLE "resume_replacement_audit" ALTER COLUMN "kind" DROP DEFAULT`,
    );
    await queryRunner.query(
      `ALTER TYPE "${KIND_TYPE}" RENAME TO "${KIND_TYPE}_old"`,
    );
    await queryRunner.query(
      `CREATE TYPE "${KIND_TYPE}" AS ENUM (${KINDS_BEFORE.map((kind) => `'${kind}'`).join(', ')})`,
    );
    await queryRunner.query(
      `ALTER TABLE "resume_replacement_audit" ALTER COLUMN "kind" TYPE "${KIND_TYPE}" USING "kind"::text::"${KIND_TYPE}"`,
    );
    await queryRunner.query(
      `ALTER TABLE "resume_replacement_audit" ALTER COLUMN "kind" SET DEFAULT 'replacement'`,
    );
    await queryRunner.query(`DROP TYPE "${KIND_TYPE}_old"`);
  }
}
