import { Test } from '@nestjs/testing';
import { getQueueToken } from '@nestjs/bull';
import { getRepositoryToken } from '@nestjs/typeorm';
import { ResumeQueueService } from './resume-queue.service';
import { ResumeContentService } from './resume-content.service';
import { QueueService } from '../../queue/queue.service';
import { QueueMessage } from '../../../database/entities/queue-message.entity';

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
