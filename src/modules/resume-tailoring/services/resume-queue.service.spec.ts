import { Test } from '@nestjs/testing';
import { getQueueToken } from '@nestjs/bull';
import { getRepositoryToken } from '@nestjs/typeorm';
import { ResumeQueueService } from './resume-queue.service';
import { ResumeContentService } from './resume-content.service';
import { QueueService } from '../../queue/queue.service';
import { QueueMessage } from '../../../database/entities/queue-message.entity';
import { QueueMessageStatus } from '../../../shared/enums/queue-message.enum';

describe('ResumeQueueService.addProfileEnrichmentJob (one job per user)', () => {
  const USER_ID = 'user-1';
  const EXPECTED_JOB_ID = `enrich_profile:${USER_ID}`;

  let service: ResumeQueueService;
  let enrichmentQueue: { getJob: jest.Mock; add: jest.Mock };
  let createQueueJob: jest.Mock;

  const existingJobIn = (state: string) => ({
    getState: jest.fn().mockResolvedValue(state),
    remove: jest.fn().mockResolvedValue(undefined),
  });

  beforeEach(async () => {
    enrichmentQueue = {
      getJob: jest.fn().mockResolvedValue(null),
      add: jest.fn().mockResolvedValue({ id: EXPECTED_JOB_ID }),
    };
    createQueueJob = jest
      .fn()
      .mockResolvedValue({ id: 'qm-1', correlationId: 'c-1' });

    const moduleRef = await Test.createTestingModule({
      providers: [
        ResumeQueueService,
        { provide: getQueueToken('resume_processing'), useValue: {} },
        {
          provide: getQueueToken('profile_enrichment'),
          useValue: enrichmentQueue,
        },
        { provide: getQueueToken('changes_diff'), useValue: {} },
        { provide: getRepositoryToken(QueueMessage), useValue: {} },
        { provide: ResumeContentService, useValue: {} },
        { provide: QueueService, useValue: { createQueueJob } },
      ],
    }).compile();

    service = moduleRef.get(ResumeQueueService);
  });

  it('queues a job under a per-user job id when none exists', async () => {
    await expect(service.addProfileEnrichmentJob(USER_ID)).resolves.toBe(true);

    expect(enrichmentQueue.add).toHaveBeenCalledWith(
      'enrich_profile',
      { queueMessageId: 'qm-1', userId: USER_ID },
      expect.objectContaining({ jobId: EXPECTED_JOB_ID }),
    );
  });

  it.each(['waiting', 'delayed', 'active'])(
    'skips when a job is already %s',
    async (state) => {
      enrichmentQueue.getJob.mockResolvedValue(existingJobIn(state));

      await expect(service.addProfileEnrichmentJob(USER_ID)).resolves.toBe(
        false,
      );

      expect(createQueueJob).not.toHaveBeenCalled();
      expect(enrichmentQueue.add).not.toHaveBeenCalled();
    },
  );

  it.each(['completed', 'failed'])(
    'replaces a finished (%s) job so enrichment can run again',
    async (state) => {
      const finished = existingJobIn(state);
      enrichmentQueue.getJob.mockResolvedValue(finished);

      await expect(service.addProfileEnrichmentJob(USER_ID)).resolves.toBe(
        true,
      );

      expect(finished.remove).toHaveBeenCalled();
      expect(enrichmentQueue.add).toHaveBeenCalled();
    },
  );
});

describe('ResumeQueueService.addResumeProcessingJob when Bull rejects the job', () => {
  it('removes the content-less extract, marks the message failed and rethrows', async () => {
    const resumeContentService = {
      findExistingByFileHash: jest.fn().mockResolvedValue(null),
      createExtractedResumeRecord: jest
        .fn()
        .mockImplementation((record: { id: string }) =>
          Promise.resolve({ ...record, fileSize: 0 }),
        ),
      deleteExtractedResume: jest.fn().mockResolvedValue(true),
    };
    const queueService = {
      createQueueJob: jest.fn().mockResolvedValue({ id: 'qm-1' }),
      updateQueueMessageStatus: jest.fn().mockResolvedValue(undefined),
    };

    const moduleRef = await Test.createTestingModule({
      providers: [
        ResumeQueueService,
        {
          provide: getQueueToken('resume_processing'),
          useValue: {
            add: jest.fn().mockRejectedValue(new Error('Redis down')),
          },
        },
        { provide: getQueueToken('profile_enrichment'), useValue: {} },
        { provide: getQueueToken('changes_diff'), useValue: {} },
        { provide: getRepositoryToken(QueueMessage), useValue: {} },
        { provide: ResumeContentService, useValue: resumeContentService },
        { provide: QueueService, useValue: queueService },
      ],
    }).compile();

    await expect(
      moduleRef
        .get(ResumeQueueService)
        .addResumeProcessingJob('user-1', {
          id: 'resume-file-1',
          fileName: 'cv.pdf',
          s3Url: 'https://bucket/cv.pdf',
          fileSize: 1234,
        }),
    ).rejects.toThrow('Redis down');

    const [{ id: createdExtractId }] = resumeContentService
      .createExtractedResumeRecord.mock.calls[0] as [{ id: string }];
    expect(resumeContentService.deleteExtractedResume).toHaveBeenCalledWith(
      createdExtractId,
      'user-1',
    );
    expect(queueService.updateQueueMessageStatus).toHaveBeenCalledWith(
      'qm-1',
      QueueMessageStatus.FAILED,
      expect.objectContaining({ errorDetails: 'Redis down' }),
    );
  });
});
