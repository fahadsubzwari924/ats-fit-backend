import type { Job } from 'bull';
import { BatchTailoringV2Processor } from './batch-tailoring-v2.processor';
import { BatchRunLifecycleService } from './batch-run-lifecycle.service';
import { RunEventsPublisher } from './run-events.publisher';
import { RunJobStageReporter } from './run-job-stage-reporter';
import { BatchJobErrorClassifierService } from '../services/batch-job-error-classifier.service';
import { BATCH_V2_SSE_EVENT_NAMES } from './constants/batch-tailoring-v2.constants';
import { TAILORING_RUN_SSE_EVENTS } from './constants/tailoring-runs.constants';
import { JobRelevanceVerdict } from '../../job-relevance/enums/job-relevance-verdict.enum';
import { UserType } from '../../../database/entities/user.entity';
import { TailoringStage } from '../enums/tailoring-stage.enum';
import type { BatchJobPayloadV2 } from './interfaces/batch-job-payload.interface';
import type { ResumeGenerationInput } from '../interfaces/resume-generation.interface';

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
  jobApplicationId: 'job-app-1',
};

const changeCounts = {
  keywordsAdded: 4,
  sectionsChanged: 3,
  bulletsChanged: 5,
};

const pdfResult = {
  kind: 'pdf',
  resumeGenerationId: 'gen-1',
  filename: 'resume.pdf',
  keywordsAdded: 3,
  sectionsChanged: 2,
  matchScore: null,
};

type Patch = { state?: string; stage?: string; error_message?: string };

function setup(
  generate: (input: ResumeGenerationInput) => Promise<unknown>,
  options: { finishedStates?: string[] } = {},
) {
  const finished = new Set(options.finishedStates ?? []);
  const jobRepo = {
    update: jest.fn((criteria: { state?: unknown }, patch: Patch) => {
      // A conditional update (state: Not(In(terminal))) misses a finished row.
      const isConditional = criteria.state !== undefined;
      const affected = isConditional && finished.size ? 0 : 1;
      if (patch.state) finished.clear();
      return Promise.resolve({ affected });
    }),
  };
  const runRepo = {
    update: jest.fn().mockResolvedValue(undefined),
    query: jest.fn(async (sql: string) => {
      if (sql.includes('RETURNING total_jobs')) {
        const failed = jobRepo.update.mock.calls.some(
          ([, patch]) => patch.state === 'failed',
        );
        return [
          {
            total_jobs: 1,
            completed_jobs: failed ? 0 : 1,
            failed_jobs: failed ? 1 : 0,
            status: failed ? 'failed' : 'completed',
            user_id: 'user-a',
            completed_at: new Date(),
            duration_ms: '1500',
          },
        ];
      }
      if (sql.includes('RETURNING last_event_id')) {
        return [{ last_event_id: 1 }];
      }
      return [];
    }),
  };
  const batchEvents = { publish: jest.fn() };
  const runEvents = { publish: jest.fn() };
  const rateLimitService = { recordUsage: jest.fn() };
  const publisher = new RunEventsPublisher(
    runRepo as never,
    batchEvents as never,
    runEvents as never,
  );
  const credit = { refund: jest.fn(), chargeAgainIfRefunded: jest.fn() };
  const lifecycle = new BatchRunLifecycleService(
    jobRepo as never,
    runRepo as never,
    publisher,
    credit as never,
  );
  const processor = new BatchTailoringV2Processor(
    jobRepo as never,
    runRepo as never,
    { generateOptimizedResume: jest.fn(generate) } as never,
    lifecycle,
    publisher,
    new RunJobStageReporter(jobRepo as never, publisher),
    rateLimitService as never,
    new BatchJobErrorClassifierService(),
    { countsFor: jest.fn().mockResolvedValue(changeCounts) } as never,
    credit as never,
  );
  const run = () =>
    processor.handle({ data: payload } as Job<BatchJobPayloadV2>);
  const runEventNames = () =>
    runEvents.publish.mock.calls.map(
      ([event]) => (event as { eventName: string }).eventName,
    );
  const batchEventNames = () =>
    batchEvents.publish.mock.calls.map(
      ([event]) => (event as { eventName: string }).eventName,
    );
  return {
    credit,
    jobRepo,
    runRepo,
    runEvents,
    rateLimitService,
    run,
    runEventNames,
    batchEventNames,
  };
}

const lowFit = () =>
  Promise.resolve({
    kind: 'low_fit_warning',
    relevance: { score: 22, verdict: JobRelevanceVerdict.LOW },
  });

describe('BatchTailoringV2Processor low-fit job', () => {
  it('marks the job failed with a non-retryable LOW_FIT error', async () => {
    const { jobRepo, run } = setup(lowFit);
    await run();

    const failedUpdate = jobRepo.update.mock.calls.find(
      ([, patch]) => patch.state === 'failed',
    );
    expect(failedUpdate?.[0]).toEqual(
      expect.objectContaining({ id: BATCH_JOB_ID }),
    );
    const envelope = JSON.parse(failedUpdate?.[1].error_message ?? '{}');
    expect(envelope).toMatchObject({ category: 'LOW_FIT', retryable: false });
  });

  it('counts the job as failed and finishes the batch', async () => {
    const { runRepo, run, batchEventNames, runEventNames } = setup(lowFit);
    await run();

    const sqls = runRepo.query.mock.calls.map(([sql]) => sql);
    expect(
      sqls.some((sql) => sql.includes('failed_jobs = failed_jobs +')),
    ).toBe(true);
    expect(batchEventNames()).toContain(BATCH_V2_SSE_EVENT_NAMES.JOB_FAILED);
    expect(batchEventNames()).toContain(
      BATCH_V2_SSE_EVENT_NAMES.BATCH_COMPLETED,
    );
    expect(runEventNames()).toEqual(
      expect.arrayContaining([
        TAILORING_RUN_SSE_EVENTS.JOB_FAILED,
        TAILORING_RUN_SSE_EVENTS.RUN_COMPLETED,
      ]),
    );
  });

  it('gives the batch run back when the run ends with nothing finished', async () => {
    const { credit, run } = setup(lowFit);
    await run();
    expect(credit.refund).toHaveBeenCalledWith(BATCH_ID);
    expect(credit.chargeAgainIfRefunded).not.toHaveBeenCalled();
  });

  it('does not use a resume credit', async () => {
    const { rateLimitService, run } = setup(lowFit);
    await run();
    expect(rateLimitService.recordUsage).not.toHaveBeenCalled();
  });
});

describe('BatchTailoringV2Processor stages and outcome (J4)', () => {
  const generateWithStages = async (input: ResumeGenerationInput) => {
    for (const stage of Object.values(TailoringStage)) {
      await input.onStage?.({ stage });
    }
    return pdfResult;
  };

  it('stores each stage and sends job_progress with step, steps and startedAt', async () => {
    const { jobRepo, runEvents, run } = setup(generateWithStages);
    await run();

    const storedStages = jobRepo.update.mock.calls
      .map(([, patch]) => patch.stage)
      .filter(Boolean);
    expect(storedStages).toEqual(Object.values(TailoringStage));
    const progress = runEvents.publish.mock.calls
      .map(([event]) => event as { eventName: string; data: Patch & object })
      .filter(
        (event) => event.eventName === TAILORING_RUN_SSE_EVENTS.JOB_PROGRESS,
      )
      .map((event) => event.data);
    expect(progress.map((data) => (data as { step: number }).step)).toEqual([
      1, 2, 3, 4,
    ]);
    expect(progress[0]).toMatchObject({
      runId: BATCH_ID,
      jobId: BATCH_JOB_ID,
      jobApplicationId: 'job-app-1',
      stage: TailoringStage.READING_JOB,
      steps: 4,
      startedAt: expect.any(String),
    });
  });

  it('records one resume credit and announces the completed job with its generation', async () => {
    const { rateLimitService, runEvents, run } = setup(generateWithStages);
    await run();

    expect(rateLimitService.recordUsage).toHaveBeenCalledTimes(1);
    const completed = runEvents.publish.mock.calls
      .map(([event]) => event as { eventName: string; data: object })
      .find(
        (event) => event.eventName === TAILORING_RUN_SSE_EVENTS.JOB_COMPLETED,
      );
    expect(completed?.data).toMatchObject({
      generationId: 'gen-1',
      jobApplicationId: 'job-app-1',
      durationMs: expect.any(Number),
    });
  });

  it('stores the change-list counts on the job and sends them, not the pipeline numbers (KB 2)', async () => {
    const { jobRepo, runEvents, run } = setup(generateWithStages);
    await run();

    const completedUpdate = jobRepo.update.mock.calls.find(
      ([, patch]) => patch.state === 'completed',
    );
    expect(completedUpdate?.[1]).toMatchObject({ change_counts: changeCounts });
    const completed = runEvents.publish.mock.calls
      .map(
        ([event]) => event as { eventName: string; data: { result: object } },
      )
      .find(
        (event) => event.eventName === TAILORING_RUN_SSE_EVENTS.JOB_COMPLETED,
      );
    expect(completed?.data.result).toMatchObject(changeCounts);
  });

  it('a finished job takes back a refunded batch run (no-op otherwise) and is not refunded', async () => {
    const { credit, run } = setup(generateWithStages);
    await run();
    expect(credit.chargeAgainIfRefunded).toHaveBeenCalledWith(
      payload.userContext,
      BATCH_ID,
    );
    expect(credit.refund).not.toHaveBeenCalled();
  });

  it('sends job_completed before run_completed', async () => {
    const { runEventNames, run } = setup(generateWithStages);
    await run();
    const names = runEventNames();
    expect(names.indexOf(TAILORING_RUN_SSE_EVENTS.JOB_COMPLETED)).toBeLessThan(
      names.indexOf(TAILORING_RUN_SSE_EVENTS.RUN_COMPLETED),
    );
  });

  it('a pipeline error fails the job without a credit', async () => {
    const { rateLimitService, runEventNames, run } = setup(() =>
      Promise.reject(new Error('AI overloaded')),
    );
    await run();
    expect(rateLimitService.recordUsage).not.toHaveBeenCalled();
    expect(runEventNames()).toContain(TAILORING_RUN_SSE_EVENTS.JOB_FAILED);
  });

  it('skips a job that was cancelled or swept before it started', async () => {
    const generate = jest.fn(generateWithStages);
    const { rateLimitService, run } = setup(generate, {
      finishedStates: ['cancelled'],
    });
    await run();
    expect(generate).not.toHaveBeenCalled();
    expect(rateLimitService.recordUsage).not.toHaveBeenCalled();
  });
});
