import { HttpStatus } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { DataSource, EntityManager } from 'typeorm';
import { User } from '../../../database/entities/user.entity';
import { Resume } from '../../../database/entities/resume.entity';
import { ExtractedResumeContent } from '../../../database/entities/extracted-resume-content.entity';
import { S3Service } from '../../../shared/modules/external/services/s3.service';
import {
  ResumeReplacementErrorCode,
  ResumeReplacementKind,
} from '../../../shared/enums/resume-replacement.enum';
import { ResumeReplacementAuditRepository } from '../repositories/resume-replacement-audit.repository';
import { OnboardingResumeService } from './onboarding-resume.service';
import { OnboardingResumeReplayService } from './onboarding-resume-replay.service';
import { ResumeUploadService } from './resume-upload.service';

describe('OnboardingResumeService (O2)', () => {
  const userId = 'user-1';
  const file = { originalname: 'new.pdf' } as Express.Multer.File;
  const uploaded = {
    id: 'file-new',
    fileName: 'new.pdf',
    asyncProcessing: {
      processingId: 'extract-new',
      status: 'queued',
      message: 'm',
    },
  };

  let user: Partial<User> | null;
  let currentFiles: Partial<Resume>[];
  let currentExtracts: Partial<ExtractedResumeContent>[];
  let changesUsed: number;
  let manager: Record<string, jest.Mock>;
  let auditRepo: Record<string, jest.Mock>;
  let upload: jest.Mock;
  let replay: jest.Mock;
  let deleteObject: jest.Mock;
  let service: OnboardingResumeService;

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
    currentFiles = [
      { id: 'file-old', s3Url: 'https://b.s3.r.amazonaws.com/old.pdf' },
    ];
    currentExtracts = [{ id: 'extract-old' }];
    changesUsed = 0;
    manager = {
      findOne: jest.fn(() => Promise.resolve(user)),
      find: jest.fn((entity: unknown) =>
        Promise.resolve(entity === Resume ? currentFiles : currentExtracts),
      ),
      delete: jest.fn().mockResolvedValue(undefined),
      remove: jest.fn().mockResolvedValue(undefined),
      create: jest.fn((_entity: unknown, values: object) => values),
      save: jest.fn((values: object) =>
        Promise.resolve({ id: 'audit-1', ...values }),
      ),
    };
    auditRepo = {
      countSucceededByKind: jest.fn(() => Promise.resolve(changesUsed)),
      recordOutcome: jest.fn().mockResolvedValue(undefined),
    };
    upload = jest.fn().mockResolvedValue(uploaded);
    replay = jest.fn().mockResolvedValue(null);
    deleteObject = jest.fn().mockResolvedValue(undefined);

    const dataSource = {
      transaction: (work: (em: EntityManager) => Promise<unknown>) =>
        work(manager as unknown as EntityManager),
    } as unknown as DataSource;
    service = new OnboardingResumeService(
      dataSource,
      auditRepo as unknown as ResumeReplacementAuditRepository,
      { uploadAndProcess: upload } as unknown as ResumeUploadService,
      { findReplay: replay } as unknown as OnboardingResumeReplayService,
      {
        deleteObject,
        extractS3KeyFromUrl: (url: string) => url.split('/').pop(),
      } as unknown as S3Service,
      { get: () => 'bucket' } as unknown as ConfigService,
    );
  });

  it('a second file removes the previous upload and counts one change', async () => {
    const result = await service.uploadDuringOnboarding({
      userId,
      file,
      idempotencyKey: 'k1',
    });

    expect(manager.delete).toHaveBeenCalledWith(
      ExtractedResumeContent,
      expect.objectContaining({ userId }),
    );
    expect(manager.remove).toHaveBeenCalledWith(currentFiles);
    expect(deleteObject).toHaveBeenCalledWith({
      bucketName: 'bucket',
      key: 'old.pdf',
    });
    expect(manager.save).toHaveBeenCalledWith(
      expect.objectContaining({
        kind: ResumeReplacementKind.ONBOARDING_CHANGE,
        idempotencyKey: 'k1',
      }),
    );
    expect(upload).toHaveBeenCalledWith(userId, file);
    expect(result.onboardingChanges).toEqual({
      used: 1,
      limit: 3,
      remaining: 2,
    });
    expect(auditRepo.recordOutcome).toHaveBeenCalledWith('audit-1', {
      succeeded: true,
      failureCode: null,
      newExtractId: 'extract-new',
    });
  });

  it('the first upload is free and removes nothing', async () => {
    currentFiles = [];
    currentExtracts = [];

    const result = await service.uploadDuringOnboarding({ userId, file });

    expect(manager.delete).not.toHaveBeenCalled();
    expect(manager.save).toHaveBeenCalledWith(
      expect.objectContaining({
        kind: ResumeReplacementKind.ONBOARDING_UPLOAD,
      }),
    );
    expect(result.onboardingChanges.used).toBe(0);
  });

  it('the 4th change is refused with 429 and nothing is removed', async () => {
    changesUsed = 3;

    const error = await errorOf(
      service.uploadDuringOnboarding({ userId, file }),
    );

    expect(error.status).toBe(HttpStatus.TOO_MANY_REQUESTS);
    expect(error.code).toBe(
      ResumeReplacementErrorCode.ONBOARDING_RESUME_CHANGE_LIMIT_REACHED,
    );
    expect(error.details).toEqual({ used: 3, limit: 3, remaining: 0 });
    expect(manager.delete).not.toHaveBeenCalled();
    expect(upload).not.toHaveBeenCalled();
  });

  it('is refused with 409 after onboarding', async () => {
    user = { id: userId, onboarding_completed: true };

    const error = await errorOf(
      service.uploadDuringOnboarding({ userId, file }),
    );

    expect(error.status).toBe(HttpStatus.CONFLICT);
    expect(error.code).toBe(
      ResumeReplacementErrorCode.ONBOARDING_ALREADY_COMPLETED,
    );
    expect(upload).not.toHaveBeenCalled();
  });

  it('a failed upload does not count as a change', async () => {
    upload.mockRejectedValue(new Error('S3 down'));

    await expect(
      service.uploadDuringOnboarding({ userId, file }),
    ).rejects.toThrow('S3 down');
    expect(auditRepo.recordOutcome).toHaveBeenCalledWith(
      'audit-1',
      expect.objectContaining({ succeeded: false }),
    );
  });

  it('a replayed Idempotency-Key returns the current resume without uploading', async () => {
    replay.mockResolvedValue({
      ...uploaded,
      onboardingChanges: { used: 1, limit: 3, remaining: 2 },
    });

    await service.uploadDuringOnboarding({
      userId,
      file,
      idempotencyKey: 'k1',
    });

    expect(replay).toHaveBeenCalledWith(userId, 'k1');
    expect(manager.findOne).not.toHaveBeenCalled();
    expect(upload).not.toHaveBeenCalled();
  });
});
