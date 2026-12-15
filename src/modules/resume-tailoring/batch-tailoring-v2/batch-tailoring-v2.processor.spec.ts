import type { Job } from 'bull';
import { BatchTailoringV2Processor } from './batch-tailoring-v2.processor';
import { BatchJobErrorClassifierService } from '../services/batch-job-error-classifier.service';
import { BATCH_V2_SSE_EVENT_NAMES } from './constants/batch-tailoring-v2.constants';
import { JobRelevanceVerdict } from '../../job-relevance/enums/job-relevance-verdict.enum';
import { UserType } from '../../../database/entities/user.entity';
import type { BatchJobPayloadV2 } from './interfaces/batch-job-payload.interface';

const BATCH_ID = 'batch-1';
const BATCH_JOB_ID = 'job-1';

const payload: BatchJobPayloadV2 = {
  batchId: BATCH_ID,
  batchJobId: BATCH_JOB_ID,
  jobIndex: 0,
  totalJobs: 1,
  userId: 'user-a',
  jobPosition: 'Engineer',
  companyName: 'Acme',
  jobDescription: 'Build NestJS services',
  templateId: 'template-1',
  userContext: {
    userId: 'user-a',
    userType: UserType.REGISTERED,
    plan: 'premium',
    isPremium: true,
  },
  acknowledgeLowFit: false,
};

describe('BatchTailoringV2Processor low-fit job', () => {
  let jobRepo: { update: jest.Mock };
  let runRepo: { update: jest.Mock; query: jest.Mock };
  let events: { publish: jest.Mock };
  let rateLimitService: { recordUsage: jest.Mock };
  let processor: BatchTailoringV2Processor;

  beforeEach(() => {
    jobRepo = { update: jest.fn().mockResolvedValue(undefined) };
    runRepo = {
      update: jest.fn().mockResolvedValue(undefined),
      query: jest.fn(async (sql: string) => {
        if (sql.includes('RETURNING total_jobs')) {
          return [{ total_jobs: 1, completed_jobs: 0, failed_jobs: 1 }];
        }
        if (sql.includes('RETURNING last_event_id')) {
          return [{ last_event_id: 1 }];
        }
        return [];
      }),
    };
    events = { publish: jest.fn() };
    rateLimitService = { recordUsage: jest.fn() };
    const orchestrator = {
      generateOptimizedResume: jest.fn().mockResolvedValue({
        kind: 'low_fit_warning',
        relevance: { score: 22, verdict: JobRelevanceVerdict.LOW },
      }),
    };
    processor = new BatchTailoringV2Processor(
      jobRepo as never,
      runRepo as never,
      orchestrator as never,
      events as never,
      rateLimitService as never,
      new BatchJobErrorClassifierService(),
    );
  });

  const run = () =>
    processor.handle({ data: payload } as Job<BatchJobPayloadV2>);

  it('marks the job failed with a non-retryable LOW_FIT error', async () => {
    await run();

    const failedUpdate = jobRepo.update.mock.calls.find(
      ([, patch]) => (patch as { state?: string }).state === 'failed',
    );
    expect(failedUpdate).toBeDefined();
    expect(failedUpdate?.[0]).toEqual({ id: BATCH_JOB_ID });
    const envelope = JSON.parse(
      (failedUpdate?.[1] as { error_message: string }).error_message,
    );
    expect(envelope).toMatchObject({ category: 'LOW_FIT', retryable: false });
  });

  it('counts the job as failed and finishes the batch', async () => {
    await run();

    const sqls = runRepo.query.mock.calls.map(([sql]) => sql as string);
    expect(
      sqls.some((sql) => sql.includes('failed_jobs = failed_jobs +')),
    ).toBe(true);
    const eventNames = events.publish.mock.calls.map(
      ([event]) => (event as { eventName: string }).eventName,
    );
    expect(eventNames).toContain(BATCH_V2_SSE_EVENT_NAMES.JOB_FAILED);
    expect(eventNames).toContain(BATCH_V2_SSE_EVENT_NAMES.BATCH_COMPLETED);
  });

  it('does not use a resume credit', async () => {
    await run();

    expect(rateLimitService.recordUsage).not.toHaveBeenCalled();
  });
});
