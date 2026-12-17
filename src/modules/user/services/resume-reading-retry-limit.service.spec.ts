import { HttpStatus } from '@nestjs/common';
import { DataSource, EntityManager } from 'typeorm';
import {
  ResumeReplacementErrorCode,
  ResumeReplacementKind,
} from '../../../shared/enums/resume-replacement.enum';
import { ResumeReplacementAuditRepository } from '../repositories/resume-replacement-audit.repository';
import { ResumeReadingRetryLimitService } from './resume-reading-retry-limit.service';

describe('ResumeReadingRetryLimitService', () => {
  const now = new Date('2026-12-17T15:30:00.000Z');
  let used: number;
  let manager: Record<string, jest.Mock>;
  let auditRepo: Record<string, jest.Mock>;
  let service: ResumeReadingRetryLimitService;

  beforeEach(() => {
    jest.useFakeTimers({ now });
    used = 0;
    manager = {
      query: jest.fn().mockResolvedValue([]),
      create: jest.fn((_entity: unknown, values: object) => values),
      save: jest.fn((values: object) =>
        Promise.resolve({ id: 'audit-1', ...values }),
      ),
    };
    auditRepo = {
      countSucceededByKindSince: jest.fn(() => Promise.resolve(used)),
      recordOutcome: jest.fn().mockResolvedValue(undefined),
    };
    const dataSource = {
      transaction: (work: (em: EntityManager) => Promise<unknown>) =>
        work(manager as unknown as EntityManager),
    } as unknown as DataSource;
    service = new ResumeReadingRetryLimitService(
      dataSource,
      auditRepo as unknown as ResumeReplacementAuditRepository,
    );
  });

  afterEach(() => jest.useRealTimers());

  it('counts a retry from the start of the UTC day, under the user lock', async () => {
    used = 2;

    const claim = await service.claim('user-1', 'extract-1');

    expect(manager.query).toHaveBeenCalledWith(
      expect.stringContaining('FOR UPDATE'),
      ['user-1'],
    );
    expect(auditRepo.countSucceededByKindSince).toHaveBeenCalledWith(
      'user-1',
      ResumeReplacementKind.READING_RETRY,
      new Date('2026-12-17T00:00:00.000Z'),
      manager,
    );
    expect(manager.save).toHaveBeenCalledWith(
      expect.objectContaining({
        kind: ResumeReplacementKind.READING_RETRY,
        succeeded: true,
        newExtractId: 'extract-1',
      }),
    );
    expect(claim).toEqual({
      auditId: 'audit-1',
      retries: {
        limit: 5,
        remaining: 2,
        resetsAt: '2026-12-18T00:00:00.000Z',
      },
    });
  });

  it('the 6th retry of the day is refused with 429 and details', async () => {
    used = 5;

    const error = (await service
      .claim('user-1', 'extract-1')
      .catch((e: unknown) => e)) as {
      getStatus: () => number;
      getResponse: () => { errorCode: string; details: unknown };
    };

    expect(error.getStatus()).toBe(HttpStatus.TOO_MANY_REQUESTS);
    expect(error.getResponse().errorCode).toBe(
      ResumeReplacementErrorCode.RESUME_READING_RETRY_LIMIT_REACHED,
    );
    expect(error.getResponse().details).toEqual({
      limit: 5,
      remaining: 0,
      resetsAt: '2026-12-18T00:00:00.000Z',
    });
    expect(manager.save).not.toHaveBeenCalled();
  });

  it('release marks the retry as not succeeded', async () => {
    await service.release('audit-1', 'X');

    expect(auditRepo.recordOutcome).toHaveBeenCalledWith('audit-1', {
      succeeded: false,
      failureCode: 'X',
      newExtractId: null,
    });
  });
});
