import { Job } from 'bull';
import { Repository } from 'typeorm';
import { QueueMessage } from '../../../database/entities/queue-message.entity';
import { QueueMessageStatus } from '../../../shared/enums/queue-message.enum';
import { ResumeProfileEnrichmentService } from '../services/resume-profile-enrichment.service';
import { ProfileEnrichmentJobData } from '../interfaces/resume-extraction.interface';
import { ResumeProfileEnrichmentProcessor } from './resume-profile-enrichment.processor';

describe('ResumeProfileEnrichmentProcessor failures', () => {
  const MAX_ATTEMPTS = 2;
  let statuses: QueueMessageStatus[];
  let enrichProfile: jest.Mock;
  let processor: ResumeProfileEnrichmentProcessor;

  const jobOn = (attemptsMade: number) =>
    ({
      id: 'job-1',
      data: { queueMessageId: 'qm-1', userId: 'user-1' },
      attemptsMade,
      opts: { attempts: MAX_ATTEMPTS },
      progress: jest.fn().mockResolvedValue(undefined),
    }) as unknown as Job<ProfileEnrichmentJobData>;

  beforeEach(() => {
    statuses = [];
    const builder = {
      update: () => builder,
      set: (values: { status: QueueMessageStatus }) => {
        statuses.push(values.status);
        return builder;
      },
      where: () => builder,
      execute: () => Promise.resolve(),
    };
    enrichProfile = jest.fn().mockRejectedValue(new Error('LLM timeout'));
    processor = new ResumeProfileEnrichmentProcessor(
      {
        createQueryBuilder: () => builder,
      } as unknown as Repository<QueueMessage>,
      { enrichProfile } as unknown as ResumeProfileEnrichmentService,
    );
  });

  it('a failure with a retry left keeps the message processing', async () => {
    await expect(processor.handleProfileEnrichment(jobOn(0))).rejects.toThrow(
      'LLM timeout',
    );

    expect(statuses).toEqual([QueueMessageStatus.PROCESSING]);
  });

  it('a failure on the last attempt marks the message failed', async () => {
    await expect(
      processor.handleProfileEnrichment(jobOn(MAX_ATTEMPTS - 1)),
    ).rejects.toThrow('LLM timeout');

    expect(statuses).toEqual([
      QueueMessageStatus.PROCESSING,
      QueueMessageStatus.FAILED,
    ]);
  });

  it('a success marks the message completed', async () => {
    enrichProfile.mockResolvedValue({
      id: 'profile-1',
      profileCompleteness: 1,
      version: 1,
    });

    await processor.handleProfileEnrichment(jobOn(0));

    expect(statuses).toEqual([
      QueueMessageStatus.PROCESSING,
      QueueMessageStatus.COMPLETED,
    ]);
  });
});
