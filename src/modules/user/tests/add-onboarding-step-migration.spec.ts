/**
 * Backfill check for `1816300000000-AddOnboardingStepAndTermsToUsers`,
 * against a REAL throwaway Postgres where the migration is already applied.
 * `up()` is idempotent, so running it again backfills only the rows inserted
 * here at the default step.
 *
 * Skipped unless ONBOARDING_MIGRATION_TEST_DB_URL is set, e.g.
 * postgres://postgres@localhost:5437/ats_fit
 */
import { DataSource } from 'typeorm';
import { randomUUID } from 'crypto';
import { AddOnboardingStepAndTermsToUsers1816300000000 } from '../../../database/migrations/1816300000000-AddOnboardingStepAndTermsToUsers';

const databaseUrl = process.env.ONBOARDING_MIGRATION_TEST_DB_URL;
const describeLive = databaseUrl ? describe : describe.skip;

describeLive('AddOnboardingStepAndTermsToUsers (live Postgres)', () => {
  let dataSource: DataSource;
  const runId = randomUUID();

  const insertUser = async (
    label: string,
    completed: boolean,
  ): Promise<string> => {
    const [row] = await dataSource.query(
      `INSERT INTO users (full_name, email, password, onboarding_completed)
       VALUES (NULL, $1, 'x', $2) RETURNING id`,
      [`${label}-${runId}@example.com`, completed],
    );
    return row.id;
  };

  const userRow = async (id: string) =>
    (
      await dataSource.query(
        `SELECT onboarding_step, onboarding_completed_at, terms_accepted_at, terms_version
           FROM users WHERE id = $1`,
        [id],
      )
    )[0];

  beforeAll(async () => {
    dataSource = new DataSource({ type: 'postgres', url: databaseUrl });
    await dataSource.initialize();
  });

  afterAll(async () => {
    await dataSource.query(`DELETE FROM users WHERE email LIKE $1`, [
      `%-${runId}@example.com`,
    ]);
    await dataSource.destroy();
  });

  it('accepts a user without a name, backfills done for completed users only, leaves terms NULL', async () => {
    const completedId = await insertUser('completed', true);
    const pendingId = await insertUser('pending', false);

    const queryRunner = dataSource.createQueryRunner();
    await new AddOnboardingStepAndTermsToUsers1816300000000().up(queryRunner);
    await queryRunner.release();

    const completed = await userRow(completedId);
    const pending = await userRow(pendingId);
    expect(completed.onboarding_step).toBe('done');
    expect(pending.onboarding_step).toBe('upload');
    for (const row of [completed, pending]) {
      expect(row.onboarding_completed_at).toBeNull();
      expect(row.terms_accepted_at).toBeNull();
      expect(row.terms_version).toBeNull();
    }
  });
});
