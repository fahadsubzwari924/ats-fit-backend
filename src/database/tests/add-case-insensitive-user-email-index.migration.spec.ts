import { Logger } from '@nestjs/common';
import { QueryRunner } from 'typeorm';
import { AddCaseInsensitiveUserEmailIndex1815900000000 } from '../migrations/1815900000000-AddCaseInsensitiveUserEmailIndex';

const buildQueryRunner = (duplicateGroups: number) => {
  const query = jest.fn(async (sql: string) =>
    sql.includes('duplicate_groups')
      ? [{ duplicate_groups: String(duplicateGroups) }]
      : undefined,
  );
  return { runner: { query } as unknown as QueryRunner, query };
};

const executedSql = (query: jest.Mock): string =>
  query.mock.calls.map(([sql]) => sql as string).join('\n');

describe('AddCaseInsensitiveUserEmailIndex1815900000000', () => {
  const migration = new AddCaseInsensitiveUserEmailIndex1815900000000();
  let warn: jest.SpyInstance;

  beforeEach(() => {
    warn = jest.spyOn(Logger.prototype, 'warn').mockImplementation();
  });

  afterEach(() => jest.restoreAllMocks());

  it('adds a unique index on LOWER(email) when there are no case-insensitive duplicates', async () => {
    const { runner, query } = buildQueryRunner(0);

    await migration.up(runner);

    const sql = executedSql(query);
    expect(sql).toMatch(
      /CREATE UNIQUE INDEX IF NOT EXISTS "UQ_users_email_lower"\s+ON "users" \(LOWER\("email"\)\)/,
    );
    expect(warn).not.toHaveBeenCalled();
  });

  it('skips the unique index and warns when duplicates exist, keeping a lookup index', async () => {
    const { runner, query } = buildQueryRunner(2);

    await migration.up(runner);

    const sql = executedSql(query);
    expect(sql).not.toContain('CREATE UNIQUE INDEX');
    expect(sql).toMatch(
      /CREATE INDEX IF NOT EXISTS "IDX_users_email_lower"\s+ON "users" \(LOWER\("email"\)\)/,
    );
    expect(warn).toHaveBeenCalledWith(expect.stringContaining('2'));
  });

  it('falls back to the lookup index if a duplicate appears during the unique build', async () => {
    const { runner, query } = buildQueryRunner(0);

    await migration.up(runner);

    // The unique build is wrapped in a DO block that catches unique_violation.
    expect(executedSql(query)).toMatch(/EXCEPTION WHEN unique_violation/);
  });

  it('drops both indexes on down', async () => {
    const { runner, query } = buildQueryRunner(0);

    await migration.down(runner);

    const sql = executedSql(query);
    expect(sql).toContain('DROP INDEX IF EXISTS "UQ_users_email_lower"');
    expect(sql).toContain('DROP INDEX IF EXISTS "IDX_users_email_lower"');
  });
});
