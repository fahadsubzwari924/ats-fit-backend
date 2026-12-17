import { Logger } from '@nestjs/common';
import { DataSource, EntityManager } from 'typeorm';
import { ExtractedResumeContent } from '../../../database/entities/extracted-resume-content.entity';
import { ResumeReplacementAuditRepository } from '../repositories/resume-replacement-audit.repository';
import { RestoreArchivedResumeService } from './restore-archived-resume.service';

const USER_ID = 'user-1';

const buildService = (
  target: Partial<ExtractedResumeContent>,
  affected = 1,
) => {
  const updateBuilder = {
    update: jest.fn().mockReturnThis(),
    set: jest.fn().mockReturnThis(),
    where: jest.fn().mockReturnThis(),
    execute: jest.fn().mockResolvedValue({ affected }),
  };
  const em = {
    query: jest.fn().mockResolvedValue([]),
    createQueryBuilder: jest.fn(() => updateBuilder),
  };
  const dataSource = {
    getRepository: () => ({
      findOne: jest.fn().mockResolvedValue({
        id: 'archived-extract',
        userId: USER_ID,
        isActive: false,
        archivedAt: new Date(Date.now() - 60 * 60 * 1000),
        ...target,
      }),
    }),
    transaction: jest.fn((work: (m: EntityManager) => Promise<void>) =>
      work(em as unknown as EntityManager),
    ),
  };
  const auditRepo = { recordAttempt: jest.fn().mockResolvedValue({}) };
  const service = new RestoreArchivedResumeService(
    dataSource as unknown as DataSource,
    auditRepo as unknown as ResumeReplacementAuditRepository,
  );
  const sqlCalls = (): string[] =>
    em.query.mock.calls.map(([sql]) => String(sql));
  return { service, em, updateBuilder, sqlCalls };
};

describe('RestoreArchivedResumeService pairing of file and extract', () => {
  let warn: jest.SpyInstance;

  beforeEach(() => {
    warn = jest.spyOn(Logger.prototype, 'warn').mockImplementation();
  });

  afterEach(() => jest.restoreAllMocks());

  it('after a replace, restores the file the extract was read from, not the file just archived', async () => {
    const { service, updateBuilder, sqlCalls } = buildService({
      resumeId: 'file-of-archived-extract',
    });

    await service.execute(USER_ID, 'archived-extract');

    expect(updateBuilder.set).toHaveBeenCalledWith({
      isActive: true,
      archivedAt: null,
    });
    expect(updateBuilder.where).toHaveBeenCalledWith(
      'id = :resumeId AND user_id = :userId',
      { resumeId: 'file-of-archived-extract', userId: USER_ID },
    );
    expect(sqlCalls().join('\n')).not.toContain('ORDER BY archived_at DESC');
    expect(warn).not.toHaveBeenCalled();
  });

  it('for an extract with no linked file, falls back to the newest file archived before this restore and logs it', async () => {
    const { service, em, updateBuilder, sqlCalls } = buildService({
      resumeId: null,
    });

    await service.execute(USER_ID, 'archived-extract');

    expect(updateBuilder.execute).not.toHaveBeenCalled();
    const fallback = sqlCalls().find((sql) =>
      sql.includes('ORDER BY archived_at DESC'),
    );
    expect(fallback).toContain('archived_at < $2');
    const archiveActive = em.query.mock.calls.find(([sql]) =>
      String(sql).includes('UPDATE user_resumes SET "isActive" = false'),
    ) as [string, unknown[]];
    const fallbackCall = em.query.mock.calls.find(
      ([sql]) => sql === fallback,
    ) as [string, unknown[]];
    expect(fallbackCall[1][1]).toBe(archiveActive[1][0]);
    expect(warn).toHaveBeenCalledWith(
      expect.stringContaining('has no linked file'),
    );
  });

  it('falls back when the linked file no longer exists', async () => {
    const { service, sqlCalls } = buildService({ resumeId: 'gone' }, 0);

    await service.execute(USER_ID, 'archived-extract');

    expect(sqlCalls().some((sql) => sql.includes('archived_at < $2'))).toBe(
      true,
    );
    expect(warn).toHaveBeenCalled();
  });
});
