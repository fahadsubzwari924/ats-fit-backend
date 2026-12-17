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

describe('ResumeReadingRetryService (O2)', () => {
  let extracts: InMemoryRepository<ExtractedResumeContent>;
  let requeueIfFailed: jest.Mock;
  let requeue: jest.Mock;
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
    service = new ResumeReadingRetryService(
      extracts as unknown as Repository<ExtractedResumeContent>,
      {
        findOne: jest.fn().mockResolvedValue({ s3Url: 'https://b/cv.pdf' }),
      } as unknown as Repository<Resume>,
      { requeueIfFailed } as unknown as ResumeReadingProgressService,
      { requeueResumeExtraction: requeue } as unknown as ResumeQueueService,
    );
  });

  it('re-queues a failed read of the user’s own active resume', async () => {
    await expect(
      service.retryFailedRead('user-1', 'extract-1'),
    ).resolves.toEqual({
      extractId: 'extract-1',
      status: QueueMessageStatus.QUEUED,
    });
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
});
