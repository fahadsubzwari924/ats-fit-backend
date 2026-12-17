import { MigrationInterface, QueryRunner } from 'typeorm';

const KIND_TYPE = 'resume_replacement_kind';
const ONBOARDING_KINDS = [
  'onboarding_upload',
  'onboarding_change',
  'reading_retry',
];

/**
 * Onboarding file uploads are recorded in resume_replacement_audit (O2):
 * `onboarding_upload` for the first file, `onboarding_change` for each
 * "Use a different file". The 3-change cap counts `onboarding_change` rows;
 * `reading_retry` records each retry of a failed read (5 per UTC day).
 * The monthly replace quota counts only `replacement`, so these never use it.
 */
export class AddOnboardingKindsToResumeReplacementAudit1816400000000 implements MigrationInterface {
  name = 'AddOnboardingKindsToResumeReplacementAudit1816400000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    for (const kind of ONBOARDING_KINDS) {
      await queryRunner.query(
        `ALTER TYPE "${KIND_TYPE}" ADD VALUE IF NOT EXISTS '${kind}'`,
      );
    }
  }

  /** Postgres can't drop enum values: rebuild the type without them. */
  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `DELETE FROM "resume_replacement_audit" WHERE "kind"::text = ANY($1)`,
      [ONBOARDING_KINDS],
    );
    await queryRunner.query(
      `ALTER TABLE "resume_replacement_audit" ALTER COLUMN "kind" DROP DEFAULT`,
    );
    await queryRunner.query(
      `ALTER TYPE "${KIND_TYPE}" RENAME TO "${KIND_TYPE}_old"`,
    );
    await queryRunner.query(
      `CREATE TYPE "${KIND_TYPE}" AS ENUM ('replacement', 'restore')`,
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
