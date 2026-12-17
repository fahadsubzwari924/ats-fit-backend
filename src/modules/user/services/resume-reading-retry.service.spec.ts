import { HttpStatus } from '@nestjs/common';
import { Repository } from 'typeorm';
import { ExtractedResumeContent } from '../../../database/entities/extracted-resume-content.entity';
import { Resume } from '../../../database/entities/resume.entity';
import { QueueMessageStatus } from '../../../shared/enums/queue-message.enum';
import { ResumeReplacementErrorCode } from '../../../shared/enums/resume-replacement.enum';
import { InMemoryRepository } from '../../../test-support/in-memory-repository';
import { ResumeQueueService } from '../../resume-tailoring/services/resume-queue.service';
import { ResumeReadingProgressService } from '../../resume-tailoring/services/resume-reading-progress.service';
import { ResumeReadingRetryService } from './resume-reading-retry.service';
import { ResumeReadingRetryLimitService } from './resume-reading-retry-limit.service';

describe('ResumeReadingRetryService (O2)', () => {
  const retries = {
    limit: 5,
    remaining: 4,
    resetsAt: '2026-12-18T00:00:00.000Z',
  };
  let extracts: InMemoryRepository<ExtractedResumeContent>;
  let requeueIfFailed: jest.Mock;
  let requeue: jest.Mock;
  let claim: jest.Mock;
  let release: jest.Mock;
  let service: ResumeReadingRetryService;

  const extract = (overrides: Partial<ExtractedResumeContent>) =>
    ({
      id: 'extract-1',
      userId: 'user-1',
      isActive: true,
      resumeId: 'file-1',
      originalFileName: 'cv.pdf',
      fileSize: 10,
      queueMessage: {
        id: 'qm-1',
        status: QueueMessageStatus.FAILED,
        metadata: {},
        payload: {},
      },
      ...overrides,
    }) as ExtractedResumeContent;

  const statusOf = async (promise: Promise<unknown>) => {
    const error = (await promise.catch((e: unknown) => e)) as {
      getStatus: () => number;
      getResponse: () => { errorCode: string };
    };
    return [error.getStatus(), error.getResponse().errorCode];
  };

  beforeEach(() => {
    extracts = new InMemoryRepository([
      extract({}),
      extract({ id: 'extract-other', userId: 'user-2' }),
    ]);
    requeueIfFailed = jest.fn().mockResolvedValue(true);
    requeue = jest.fn().mockResolvedValue(undefined);
    claim = jest.fn().mockResolvedValue({ auditId: 'audit-1', retries });
    release = jest.fn().mockResolvedValue(undefined);
    service = new ResumeReadingRetryService(
      extracts as unknown as Repository<ExtractedResumeContent>,
      {
        findOne: jest.fn().mockResolvedValue({ s3Url: 'https://b/cv.pdf' }),
      } as unknown as Repository<Resume>,
      { requeueIfFailed } as unknown as ResumeReadingProgressService,
      { requeueResumeExtraction: requeue } as unknown as ResumeQueueService,
      { claim, release } as unknown as ResumeReadingRetryLimitService,
    );
  });

  it('re-queues a failed read of the user’s own active resume', async () => {
    await expect(
      service.retryFailedRead('user-1', 'extract-1'),
    ).resolves.toEqual({
      extractId: 'extract-1',
      status: QueueMessageStatus.QUEUED,
      retries,
    });
    expect(claim).toHaveBeenCalledWith('user-1', 'extract-1');
    expect(release).not.toHaveBeenCalled();
    expect(requeueIfFailed).toHaveBeenCalledWith('qm-1');
    expect(requeue).toHaveBeenCalledWith({
      queueMessageId: 'qm-1',
      userId: 'user-1',
      fileName: 'cv.pdf',
      s3Url: 'https://b/cv.pdf',
      fileSize: 10,
      resumeId: 'extract-1',
    });
  });

  it('another user’s resume is not found', async () => {
    expect(
      await statusOf(service.retryFailedRead('user-1', 'extract-other')),
    ).toEqual([HttpStatus.NOT_FOUND, 'ERR_RESUME_NOT_FOUND']);
    expect(requeue).not.toHaveBeenCalled();
  });

  it('a read that has not failed is refused with 409', async () => {
    requeueIfFailed.mockResolvedValue(false);

    expect(
      await statusOf(service.retryFailedRead('user-1', 'extract-1')),
    ).toEqual([
      HttpStatus.CONFLICT,
      ResumeReplacementErrorCode.RESUME_READING_NOT_FAILED,
    ]);
    expect(requeue).not.toHaveBeenCalled();
  });

  it('a read that is not failed is refused before counting a retry', async () => {
    extracts = new InMemoryRepository([
      extract({
        queueMessage: {
          id: 'qm-1',
          status: QueueMessageStatus.PROCESSING,
        } as ExtractedResumeContent['queueMessage'],
      }),
    ]);
    service = new ResumeReadingRetryService(
      extracts as unknown as Repository<ExtractedResumeContent>,
      {
        findOne: jest.fn().mockResolvedValue({ s3Url: 'https://b/cv.pdf' }),
      } as unknown as Repository<Resume>,
      { requeueIfFailed } as unknown as ResumeReadingProgressService,
      { requeueResumeExtraction: requeue } as unknown as ResumeQueueService,
      { claim, release } as unknown as ResumeReadingRetryLimitService,
    );

    expect(
      await statusOf(service.retryFailedRead('user-1', 'extract-1')),
    ).toEqual([
      HttpStatus.CONFLICT,
      ResumeReplacementErrorCode.RESUME_READING_NOT_FAILED,
    ]);
    expect(claim).not.toHaveBeenCalled();
  });

  it('a retry lost to a concurrent one is uncounted', async () => {
    requeueIfFailed.mockResolvedValue(false);

    await service.retryFailedRead('user-1', 'extract-1').catch(() => null);

    expect(release).toHaveBeenCalledWith(
      'audit-1',
      ResumeReplacementErrorCode.RESUME_READING_NOT_FAILED,
    );
  });

  it('the daily cap stops the retry before anything is re-queued', async () => {
    claim.mockRejectedValue(new Error('429'));

    await expect(
      service.retryFailedRead('user-1', 'extract-1'),
    ).rejects.toThrow('429');
    expect(requeueIfFailed).not.toHaveBeenCalled();
    expect(requeue).not.toHaveBeenCalled();
  });

  it('a retry that could not be queued is uncounted', async () => {
    requeue.mockRejectedValue(new Error('redis down'));
    const markFinalFailure = jest.fn().mockResolvedValue(undefined);
    service = new ResumeReadingRetryService(
      extracts as unknown as Repository<ExtractedResumeContent>,
      {
        findOne: jest.fn().mockResolvedValue({ s3Url: 'https://b/cv.pdf' }),
      } as unknown as Repository<Resume>,
      {
        requeueIfFailed,
        markFinalFailure,
      } as unknown as ResumeReadingProgressService,
      { requeueResumeExtraction: requeue } as unknown as ResumeQueueService,
      { claim, release } as unknown as ResumeReadingRetryLimitService,
    );

    expect(
      (await statusOf(service.retryFailedRead('user-1', 'extract-1')))[0],
    ).toBe(HttpStatus.INTERNAL_SERVER_ERROR);
    expect(release).toHaveBeenCalledWith(
      'audit-1',
      'ERR_RESUME_PROCESSING_START_FAILED',
    );
  });
});
