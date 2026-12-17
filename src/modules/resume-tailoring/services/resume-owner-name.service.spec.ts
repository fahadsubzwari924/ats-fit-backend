import { Repository } from 'typeorm';
import { User } from '../../../database/entities/user.entity';
import { ResumeOwnerNameService } from './resume-owner-name.service';

describe('ResumeOwnerNameService', () => {
  let sets: unknown[];
  let conditions: string[];
  let affected: number;

  const build = () => {
    const builder = {
      update: () => builder,
      set: (values: unknown) => (sets.push(values), builder),
      where: (sql: string) => (conditions.push(sql), builder),
      andWhere: (sql: string) => (conditions.push(sql), builder),
      execute: () => Promise.resolve({ affected }),
    };
    return new ResumeOwnerNameService({
      createQueryBuilder: () => builder,
    } as unknown as Repository<User>);
  };

  beforeEach(() => {
    sets = [];
    conditions = [];
    affected = 1;
  });

  it('fills the name only where it is empty', async () => {
    await expect(
      build().fillMissingName('u1', '  Ada   Lovelace '),
    ).resolves.toBe(true);
    expect(sets).toEqual([{ full_name: 'Ada Lovelace' }]);
    expect(conditions).toContain(
      "(full_name IS NULL OR btrim(full_name) = '')",
    );
  });

  it('reports false when the user already has a name', async () => {
    affected = 0;
    await expect(build().fillMissingName('u1', 'Ada')).resolves.toBe(false);
  });

  it('does nothing when the resume has no name', async () => {
    await expect(build().fillMissingName('u1', '  ')).resolves.toBe(false);
    expect(sets).toEqual([]);
  });
});
