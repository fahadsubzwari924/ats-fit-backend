import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * O1 + O8 (account and onboarding):
 *
 * - `users.full_name` becomes nullable: signup no longer asks for a name.
 * - `users.onboarding_step` (enum, default `upload`): the onboarding screen a
 *   returning user goes back to. Backfill: users who already finished
 *   onboarding (`onboarding_completed = true`) get `done`; everyone else keeps
 *   the default `upload`.
 * - `users.onboarding_completed_at timestamptz NULL`: when the user confirmed
 *   their resume ("Looks right"). Left NULL for users who completed before
 *   this column existed (the time is unknown).
 * - `users.terms_accepted_at timestamptz NULL`, `users.terms_version varchar
 *   NULL`: the terms a new account accepted at signup. Existing users stay
 *   NULL (unknown); never backfilled.
 *
 * Idempotent: `IF NOT EXISTS` everywhere, the enum type is created only when
 * missing, and the backfill only touches rows still at the default.
 *
 * `down()` puts `full_name` back to NOT NULL, so names that are still NULL are
 * set to '' first.
 */
export class AddOnboardingStepAndTermsToUsers1816300000000 implements MigrationInterface {
  name = 'AddOnboardingStepAndTermsToUsers1816300000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "users" ALTER COLUMN "full_name" DROP NOT NULL`,
    );

    await queryRunner.query(
      `DO $$ BEGIN
         IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'users_onboarding_step_enum') THEN
           CREATE TYPE "public"."users_onboarding_step_enum" AS ENUM('upload', 'reading', 'review', 'numbers', 'ready', 'done');
         END IF;
       END $$`,
    );
    await queryRunner.query(
      `ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "onboarding_step" "public"."users_onboarding_step_enum" NOT NULL DEFAULT 'upload'`,
    );
    await queryRunner.query(
      `UPDATE "users" SET "onboarding_step" = 'done'
        WHERE "onboarding_completed" = true AND "onboarding_step" = 'upload'`,
    );
    await queryRunner.query(
      `ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "onboarding_completed_at" TIMESTAMP WITH TIME ZONE NULL`,
    );

    await queryRunner.query(
      `ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "terms_accepted_at" TIMESTAMP WITH TIME ZONE NULL`,
    );
    await queryRunner.query(
      `ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "terms_version" character varying NULL`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "users" DROP COLUMN IF EXISTS "terms_version"`,
    );
    await queryRunner.query(
      `ALTER TABLE "users" DROP COLUMN IF EXISTS "terms_accepted_at"`,
    );
    await queryRunner.query(
      `ALTER TABLE "users" DROP COLUMN IF EXISTS "onboarding_completed_at"`,
    );
    await queryRunner.query(
      `ALTER TABLE "users" DROP COLUMN IF EXISTS "onboarding_step"`,
    );
    await queryRunner.query(
      `DROP TYPE IF EXISTS "public"."users_onboarding_step_enum"`,
    );
    await queryRunner.query(
      `UPDATE "users" SET "full_name" = '' WHERE "full_name" IS NULL`,
    );
    await queryRunner.query(
      `ALTER TABLE "users" ALTER COLUMN "full_name" SET NOT NULL`,
    );
  }
}
