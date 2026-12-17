import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Founding rate as its own Creem product (owner decision, 18 Dec 2026).
 *
 * - `is_founding`: the row is the founding-rate twin of a regular plan. It is
 *   never listed on its own; checkout swaps to it for founding users.
 * - `base_plan_id`: the regular plan it stands in for (Pro Monthly). A founding
 *   row must name one; a regular row must not.
 * - `price` becomes nullable: amounts come from the payment provider and the
 *   column only keeps the last-known value. NULL means "not read yet", never
 *   a guessed number.
 */
export class AddFoundingPlanToSubscriptionPlans1817500000000 implements MigrationInterface {
  name = 'AddFoundingPlanToSubscriptionPlans1817500000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "subscription_plans"
        ADD COLUMN IF NOT EXISTS "is_founding" boolean NOT NULL DEFAULT false,
        ADD COLUMN IF NOT EXISTS "base_plan_id" uuid NULL
    `);
    await queryRunner.query(`
      ALTER TABLE "subscription_plans"
        ADD CONSTRAINT "FK_subscription_plans_base_plan"
        FOREIGN KEY ("base_plan_id") REFERENCES "subscription_plans"("id")
        ON DELETE RESTRICT
    `);
    await queryRunner.query(`
      ALTER TABLE "subscription_plans"
        ADD CONSTRAINT "CHK_subscription_plans_founding_base"
        CHECK ("is_founding" = ("base_plan_id" IS NOT NULL))
    `);
    await queryRunner.query(`
      ALTER TABLE "subscription_plans" ALTER COLUMN "price" DROP NOT NULL
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      DELETE FROM "subscription_plans" s
      WHERE s."is_founding" = true
        AND NOT EXISTS (SELECT 1 FROM "user_subscriptions" u WHERE u."subscription_plan_id" = s."id")
        AND NOT EXISTS (SELECT 1 FROM "payment_history" p WHERE p."subscription_plan_id" = s."id")
    `);
    await queryRunner.query(`
      UPDATE "subscription_plans" SET "price" = 0 WHERE "price" IS NULL
    `);
    await queryRunner.query(`
      ALTER TABLE "subscription_plans" ALTER COLUMN "price" SET NOT NULL
    `);
    await queryRunner.query(`
      ALTER TABLE "subscription_plans"
        DROP CONSTRAINT IF EXISTS "CHK_subscription_plans_founding_base",
        DROP CONSTRAINT IF EXISTS "FK_subscription_plans_base_plan"
    `);
    await queryRunner.query(`
      ALTER TABLE "subscription_plans"
        DROP COLUMN IF EXISTS "base_plan_id",
        DROP COLUMN IF EXISTS "is_founding"
    `);
  }
}
