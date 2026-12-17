import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Pro Annual carried a typed "Best value — save 38%" feature, a figure worked
 * out from prices that now live in the payment provider. GET /subscriptions/plans
 * computes that line from the live amounts, so the stored copy is removed.
 * Order of the remaining features is kept.
 */
export class RemoveStaticAnnualSavingsFeature1817600000000 implements MigrationInterface {
  name = 'RemoveStaticAnnualSavingsFeature1817600000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      UPDATE "subscription_plans" p
      SET "features" = (
        SELECT COALESCE(jsonb_agg(f.value ORDER BY f.ordinality), '[]'::jsonb)
        FROM jsonb_array_elements(p."features") WITH ORDINALITY AS f(value, ordinality)
        WHERE NOT (jsonb_typeof(f.value) = 'string' AND f.value #>> '{}' LIKE 'Best value%')
      )
      WHERE jsonb_typeof(p."features") = 'array'
        AND EXISTS (
          SELECT 1 FROM jsonb_array_elements(p."features") AS e(value)
          WHERE jsonb_typeof(e.value) = 'string' AND e.value #>> '{}' LIKE 'Best value%'
        )
    `);
  }

  public async down(): Promise<void> {
    // Nothing to restore: the line is computed from live prices.
  }
}
