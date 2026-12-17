import { QueryRunner } from 'typeorm';
import { CreateJobApplicationNotes1816800000000 } from './1816800000000-CreateJobApplicationNotes';

describe('CreateJobApplicationNotes1816800000000', () => {
  const run = async (direction: 'up' | 'down'): Promise<string[]> => {
    const statements: string[] = [];
    const queryRunner = {
      query: jest.fn((sql: string) => {
        statements.push(sql.replace(/\s+/g, ' ').trim());
        return Promise.resolve();
      }),
    } as unknown as QueryRunner;
    await new CreateJobApplicationNotes1816800000000()[direction](queryRunner);
    return statements;
  };

  it('copies each non-blank old note into one dated note, then empties the column', async () => {
    const statements = await run('up');
    const copyIndex = statements.findIndex((sql) =>
      sql.startsWith('INSERT INTO "job_application_notes"'),
    );
    const clearIndex = statements.findIndex((sql) =>
      sql.startsWith('UPDATE "job_applications" SET "notes" = NULL'),
    );
    expect(copyIndex).toBeGreaterThan(0);
    expect(clearIndex).toBeGreaterThan(copyIndex);
    expect(statements[copyIndex]).toContain(`btrim(ja."notes") <> ''`);
    expect(statements[copyIndex]).toContain('ja."updated_at", ja."updated_at"');
  });

  it('down refills the old column before dropping the table', async () => {
    const statements = await run('down');
    expect(statements[0]).toContain('UPDATE "job_applications" ja SET "notes"');
    expect(statements[1]).toBe('DROP TABLE IF EXISTS "job_application_notes"');
  });
});
