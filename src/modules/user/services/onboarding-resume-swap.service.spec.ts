import { HttpStatus } from '@nestjs/common';
import { DataSource, EntityManager } from 'typeorm';
import { User } from '../../../database/entities/user.entity';
import { Resume } from '../../../database/entities/resume.entity';
import { ExtractedResumeContent } from '../../../database/entities/extracted-resume-content.entity';
import {
  ResumeReplacementErrorCode,
  ResumeReplacementKind,
} from '../../../shared/enums/resume-replacement.enum';
import { ResumeReplacementAuditRepository } from '../repositories/resume-replacement-audit.repository';
import { OnboardingResumeSwapService } from './onboarding-resume-swap.service';

describe('OnboardingResumeSwapService (O2)', () => {
  const userId = 'user-1';
  const newFile = {
    s3Url: 'https://b/new.pdf',
    fileName: 'new.pdf',
    fileSize: 10,
    mimeType: 'application/pdf',
  };

  let user: Partial<User> | null;
  let currentFiles: Partial<Resume>[];
  let currentExtracts: Partial<ExtractedResumeContent>[];
  let changesUsed: number;
  let manager: Record<string, jest.Mock>;
  let service: OnboardingResumeSwapService;

  const errorOf = async (promise: Promise<unknown>) => {
    const error = (await promise.catch((e: unknown) => e)) as {
      getStatus: () => number;
      getResponse: () => { errorCode: string; details: unknown };
    };
    return {
      status: error.getStatus(),
      code: error.getResponse().errorCode,
      details: error.getResponse().details,
    };
  };

  beforeEach(() => {
    user = { id: userId, onboarding_completed: false };
    currentFiles = [{ id: 'file-old', s3Url: 'https://b/old.pdf' }];
    currentExtracts = [{ id: 'extract-old' }];
    changesUsed = 0;
    let saved = 0;
    manager = {
      findOne: jest.fn(() => Promise.resolve(user)),
      find: jest.fn((entity: unknown) =>
        Promise.resolve(entity === Resume ? currentFiles : currentExtracts),
      ),
      update: jest.fn().mockResolvedValue(undefined),
      delete: jest.fn().mockResolvedValue(undefined),
      create: jest.fn((_entity: unknown, values: object) => values),
      save: jest.fn((values: object) =>
        Promise.resolve({
          id: saved++ === 0 ? 'file-new' : 'audit-1',
          ...values,
        }),
      ),
    };
    const dataSource = {
      manager,
      transaction: (work: (em: EntityManager) => Promise<unknown>) =>
        work(manager as unknown as EntityManager),
    } as unknown as DataSource;
    service = new OnboardingResumeSwapService(dataSource, {
      countSucceededByKind: jest.fn(() => Promise.resolve(changesUsed)),
    } as unknown as ResumeReplacementAuditRepository);
  });

  it('a change sets the previous resume aside, adds the new file and counts one change', async () => {
    const swap = await service.swapIn(userId, newFile, 'k1');

    expect(manager.findOne).toHaveBeenCalledWith(
      User,
      expect.objectContaining({ lock: { mode: 'pessimistic_write' } }),
    );
    expect(manager.update).toHaveBeenCalledWith(
      ExtractedResumeContent,
      expect.objectContaining({ userId }),
      { isActive: false },
    );
    expect(manager.update).toHaveBeenCalledWith(Resume, expect.anything(), {
      isActive: false,
    });
    expect(manager.delete).not.toHaveBeenCalled();
    expect(manager.save).toHaveBeenCalledWith(
      expect.objectContaining({
        kind: ResumeReplacementKind.ONBOARDING_CHANGE,
        idempotencyKey: 'k1',
      }),
    );
    expect(swap).toEqual(
      expect.objectContaining({
        newResumeId: 'file-new',
        previousFileUrls: ['https://b/old.pdf'],
        previousExtractIds: ['extract-old'],
        changes: { used: 1, limit: 3, remaining: 2 },
      }),
    );
  });

  it('the first upload is free and sets nothing aside', async () => {
    currentFiles = [];
    currentExtracts = [];

    const swap = await service.swapIn(userId, newFile);

    expect(manager.update).not.toHaveBeenCalled();
    expect(manager.save).toHaveBeenCalledWith(
      expect.objectContaining({
        kind: ResumeReplacementKind.ONBOARDING_UPLOAD,
      }),
    );
    expect(swap.changes.used).toBe(0);
  });

  it('the 4th change is refused with 429 and details', async () => {
    changesUsed = 3;

    const error = await errorOf(service.assertCanUpload(userId));

    expect(error.status).toBe(HttpStatus.TOO_MANY_REQUESTS);
    expect(error.code).toBe(
      ResumeReplacementErrorCode.ONBOARDING_RESUME_CHANGE_LIMIT_REACHED,
    );
    expect(error.details).toEqual({ used: 3, limit: 3, remaining: 0 });
    expect(manager.update).not.toHaveBeenCalled();
  });

  it('is refused with 409 after onboarding', async () => {
    user = { id: userId, onboarding_completed: true };

    const error = await errorOf(service.swapIn(userId, newFile));

    expect(error.status).toBe(HttpStatus.CONFLICT);
    expect(error.code).toBe(
      ResumeReplacementErrorCode.ONBOARDING_ALREADY_COMPLETED,
    );
  });

  it('putBack drops the new file and reactivates the previous rows', async () => {
    const swap = await service.swapIn(userId, newFile);
    manager.update.mockClear();

    await service.putBack(userId, swap);

    expect(manager.delete).toHaveBeenCalledWith(Resume, { id: 'file-new' });
    expect(manager.update).toHaveBeenCalledWith(Resume, expect.anything(), {
      isActive: true,
    });
    expect(manager.update).toHaveBeenCalledWith(
      ExtractedResumeContent,
      expect.objectContaining({ userId }),
      { isActive: true },
    );
  });

  it('removePrevious deletes only the set-aside rows', async () => {
    const swap = await service.swapIn(userId, newFile);

    await service.removePrevious(userId, swap);

    expect(manager.delete).toHaveBeenCalledWith(
      ExtractedResumeContent,
      expect.objectContaining({ userId, isActive: false }),
    );
    expect(manager.delete).toHaveBeenCalledWith(
      Resume,
      expect.objectContaining({ isActive: false }),
    );
  });
});
