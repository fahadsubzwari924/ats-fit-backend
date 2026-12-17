import { HttpStatus } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { S3Service } from '../../../shared/modules/external/services/s3.service';
import { ResumeService } from '../../resume-tailoring/services/resume.service';
import { ResumeQueueService } from '../../resume-tailoring/services/resume-queue.service';
import { TooManyRequestsException } from '../../../shared/exceptions/custom-http-exceptions';
import { ResumeReplacementErrorCode } from '../../../shared/enums/resume-replacement.enum';
import { ResumeReplacementAuditRepository } from '../repositories/resume-replacement-audit.repository';
import { OnboardingResumeService } from './onboarding-resume.service';
import { OnboardingResumeReplayService } from './onboarding-resume-replay.service';
import { OnboardingResumeSwapService } from './onboarding-resume-swap.service';
import { OnboardingResumeSwap } from '../interfaces/onboarding-resume.interface';

describe('OnboardingResumeService (O2 order)', () => {
  const userId = 'user-1';
  const newUrl = 'https://b.s3.r.amazonaws.com/new.pdf';
  const file = {
    originalname: 'new.pdf',
    size: 10,
    mimetype: 'application/pdf',
  } as Express.Multer.File;
  const swap: OnboardingResumeSwap = {
    newResumeId: 'file-new',
    previousFileIds: ['file-old'],
    previousFileUrls: ['https://b.s3.r.amazonaws.com/old.pdf'],
    previousExtractIds: ['extract-old'],
    auditId: 'audit-1',
    changes: { used: 1, limit: 3, remaining: 2 },
  };

  let calls: string[];
  let swapService: Record<string, jest.Mock>;
  let auditRepo: Record<string, jest.Mock>;
  let storeFile: jest.Mock;
  let queueJob: jest.Mock;
  let replay: jest.Mock;
  let deleteObject: jest.Mock;
  let service: OnboardingResumeService;

  const track =
    <T>(name: string, value?: T) =>
    () => {
      calls.push(name);
      return Promise.resolve(value);
    };

  beforeEach(() => {
    calls = [];
    swapService = {
      assertCanUpload: jest.fn(track('check')),
      swapIn: jest.fn(track('swapIn', swap)),
      putBack: jest.fn(track('putBack')),
      removePrevious: jest.fn(track('removePrevious')),
    };
    auditRepo = { recordOutcome: jest.fn().mockResolvedValue(undefined) };
    storeFile = jest.fn(track('store', newUrl));
    queueJob = jest.fn(track('queue', { id: 'extract-new' }));
    replay = jest.fn().mockResolvedValue(null);
    deleteObject = jest.fn((params: { key: string }) => {
      calls.push(`deleteS3:${params.key}`);
      return Promise.resolve();
    });
    service = new OnboardingResumeService(
      auditRepo as unknown as ResumeReplacementAuditRepository,
      swapService as unknown as OnboardingResumeSwapService,
      { findReplay: replay } as unknown as OnboardingResumeReplayService,
      { storeResumeFile: storeFile } as unknown as ResumeService,
      { addResumeProcessingJob: queueJob } as unknown as ResumeQueueService,
      {
        deleteObject,
        extractS3KeyFromUrl: (url: string) => url.split('/').pop(),
      } as unknown as S3Service,
      { get: () => 'bucket' } as unknown as ConfigService,
    );
  });

  it('stores and queues the new file before removing the previous one', async () => {
    const result = await service.uploadDuringOnboarding({
      userId,
      file,
      idempotencyKey: 'k1',
    });

    expect(calls).toEqual([
      'check',
      'store',
      'swapIn',
      'queue',
      'removePrevious',
      'deleteS3:old.pdf',
    ]);
    expect(swapService.swapIn).toHaveBeenCalledWith(
      userId,
      expect.objectContaining({ s3Url: newUrl, fileName: 'new.pdf' }),
      'k1',
    );
    expect(result).toEqual(
      expect.objectContaining({
        id: 'file-new',
        onboardingChanges: { used: 1, limit: 3, remaining: 2 },
      }),
    );
    expect(result.asyncProcessing.processingId).toBe('extract-new');
    expect(auditRepo.recordOutcome).toHaveBeenCalledWith('audit-1', {
      succeeded: true,
      failureCode: null,
      newExtractId: 'extract-new',
    });
  });

  it('a failed S3 upload touches nothing and counts nothing', async () => {
    storeFile.mockRejectedValue(new Error('S3 down'));

    await expect(
      service.uploadDuringOnboarding({ userId, file }),
    ).rejects.toThrow('S3 down');
    expect(swapService.swapIn).not.toHaveBeenCalled();
    expect(swapService.removePrevious).not.toHaveBeenCalled();
    expect(auditRepo.recordOutcome).not.toHaveBeenCalled();
  });

  it('a refused swap (limit hit under the lock) deletes the new object only', async () => {
    swapService.swapIn.mockRejectedValue(
      new TooManyRequestsException(
        'limit',
        ResumeReplacementErrorCode.ONBOARDING_RESUME_CHANGE_LIMIT_REACHED,
      ),
    );

    const error = (await service
      .uploadDuringOnboarding({ userId, file })
      .catch((e: unknown) => e)) as TooManyRequestsException;

    expect(error.getStatus()).toBe(HttpStatus.TOO_MANY_REQUESTS);
    expect(deleteObject).toHaveBeenCalledTimes(1);
    expect(deleteObject).toHaveBeenCalledWith({
      bucketName: 'bucket',
      key: 'new.pdf',
    });
    expect(swapService.removePrevious).not.toHaveBeenCalled();
  });

  it('a failed queueing puts the previous resume back and is not counted', async () => {
    queueJob.mockRejectedValue(new Error('redis down'));

    const error = (await service
      .uploadDuringOnboarding({ userId, file })
      .catch((e: unknown) => e)) as TooManyRequestsException;

    expect(error.getStatus()).toBe(HttpStatus.INTERNAL_SERVER_ERROR);
    expect(swapService.putBack).toHaveBeenCalledWith(userId, swap);
    expect(swapService.removePrevious).not.toHaveBeenCalled();
    expect(calls).not.toContain('deleteS3:old.pdf');
    expect(calls).toContain('deleteS3:new.pdf');
    expect(auditRepo.recordOutcome).toHaveBeenCalledWith(
      'audit-1',
      expect.objectContaining({ succeeded: false }),
    );
  });

  it('a refused pre-check stores nothing', async () => {
    swapService.assertCanUpload.mockRejectedValue(new Error('409'));

    await expect(
      service.uploadDuringOnboarding({ userId, file }),
    ).rejects.toThrow('409');
    expect(storeFile).not.toHaveBeenCalled();
  });

  it('a replayed Idempotency-Key returns the current resume without uploading', async () => {
    replay.mockResolvedValue({ id: 'file-new', onboardingChanges: {} });

    await service.uploadDuringOnboarding({
      userId,
      file,
      idempotencyKey: 'k1',
    });

    expect(replay).toHaveBeenCalledWith(userId, 'k1');
    expect(swapService.assertCanUpload).not.toHaveBeenCalled();
    expect(storeFile).not.toHaveBeenCalled();
  });
});
