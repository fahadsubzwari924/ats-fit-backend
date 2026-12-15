import { Test } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { Job } from 'bull';
import { ResumeExtractionProcessor } from './resume-extraction.processor';
import { ExtractedResumeContent } from '../../../database/entities/extracted-resume-content.entity';
import { QueueMessage } from '../../../database/entities/queue-message.entity';
import { ResumeService } from '../services/resume.service';
import { ProfileQuestionGenerationService } from '../services/profile-question-generation.service';
import { QueueMessageStatus } from '../../../shared/enums/queue-message.enum';
import { ResumeExtractionJobData } from '../interfaces/resume-extraction.interface';

describe('ResumeExtractionProcessor retry status (KB5)', () => {
  let processor: ResumeExtractionProcessor;
  let statusesWritten: QueueMessageStatus[];

  const buildJob = (attemptsMade: number): Job<ResumeExtractionJobData> =>
    ({
      id: 'job-1',
      attemptsMade,
      opts: { attempts: 3 },
      progress: jest.fn(),
      data: {
        queueMessageId: 'qm-1',
        userId: 'user-1',
        fileName: 'cv.pdf',
        s3Url: 'https://bucket/cv.pdf',
        resumeId: 'extract-1',
        fileSize: 0,
      },
    }) as unknown as Job<ResumeExtractionJobData>;

  beforeEach(async () => {
    statusesWritten = [];
    const queryBuilder = {
      update: () => queryBuilder,
      set: (values: { status: QueueMessageStatus }) => {
        statusesWritten.push(values.status);
        return queryBuilder;
      },
      where: () => queryBuilder,
      execute: jest.fn().mockResolvedValue(undefined),
    };

    const moduleRef = await Test.createTestingModule({
      providers: [
        ResumeExtractionProcessor,
        { provide: getRepositoryToken(ExtractedResumeContent), useValue: {} },
        {
          provide: getRepositoryToken(QueueMessage),
          useValue: { createQueryBuilder: () => queryBuilder },
        },
        {
          provide: ResumeService,
          useValue: {
            getResumeBufferFromS3: jest
              .fn()
              .mockRejectedValue(new Error('S3 timeout')),
          },
        },
        { provide: ProfileQuestionGenerationService, useValue: {} },
      ],
    }).compile();

    processor = moduleRef.get(ResumeExtractionProcessor);
  });

  it('keeps the message processing when Bull will retry', async () => {
    await expect(processor.handleResumeExtraction(buildJob(0))).rejects.toThrow(
      'S3 timeout',
    );

    expect(statusesWritten).toEqual([QueueMessageStatus.PROCESSING]);
  });

  it('marks the message failed on the final attempt', async () => {
    await expect(processor.handleResumeExtraction(buildJob(2))).rejects.toThrow(
      'S3 timeout',
    );

    expect(statusesWritten).toEqual([
      QueueMessageStatus.PROCESSING,
      QueueMessageStatus.FAILED,
    ]);
  });
});
