import { BatchRunLifecycleService } from './batch-run-lifecycle.service';
import { TAILORING_RUN_SSE_EVENTS } from './constants/tailoring-runs.constants';
import type { BatchJobError } from '../interfaces/batch-job-error.interface';

const ref = {
  userId: 'user-a',
  runId: 'run-1',
  jobId: 'rj-1',
  jobIndex: 0,
  jobApplicationId: null,
};
const envelope: BatchJobError = {
  category: 'UNKNOWN',
  userMessage: 'x',
  technicalDetail: '',
  retryable: true,
  occurredAt: '',
};

const noCredit = { refund: jest.fn() };

describe('BatchRunLifecycleService.recordJobFailure', () => {
  it('a job that already ended (swept twice, or completed) is not counted again', async () => {
    const runRepo = { query: jest.fn() };
    const events = { emitBatchEvent: jest.fn(), publishRunEvent: jest.fn() };
    const lifecycle = new BatchRunLifecycleService(
      { update: jest.fn().mockResolvedValue({ affected: 0 }) } as never,
      runRepo as never,
      events as never,
      noCredit as never,
    );
    await lifecycle.recordJobFailure(ref, envelope, null);
    expect(runRepo.query).not.toHaveBeenCalled();
    expect(events.publishRunEvent).not.toHaveBeenCalled();
  });

  it('counts the failure, tells both streams and finishes the run with its total time', async () => {
    const runRepo = {
      query: jest.fn(async (sql: string) =>
        sql.includes('RETURNING total_jobs')
          ? [
              {
                total_jobs: 1,
                completed_jobs: 0,
                failed_jobs: 1,
                status: 'failed',
                user_id: 'user-a',
                completed_at: new Date(),
                duration_ms: '61000.4',
              },
            ]
          : [],
      ),
    };
    const events = { emitBatchEvent: jest.fn(), publishRunEvent: jest.fn() };
    const lifecycle = new BatchRunLifecycleService(
      { update: jest.fn().mockResolvedValue({ affected: 1 }) } as never,
      runRepo as never,
      events as never,
      noCredit as never,
    );
    await lifecycle.recordJobFailure(
      ref,
      envelope,
      new Date(Date.now() - 5000),
    );
    expect(events.publishRunEvent).toHaveBeenCalledWith(
      'user-a',
      TAILORING_RUN_SSE_EVENTS.JOB_FAILED,
      expect.objectContaining({ durationMs: expect.any(Number) }),
    );
    expect(events.publishRunEvent).toHaveBeenCalledWith(
      'user-a',
      TAILORING_RUN_SSE_EVENTS.RUN_COMPLETED,
      expect.objectContaining({ status: 'failed', totalDurationMs: 61000 }),
    );
  });
});

describe('BatchRunLifecycleService.finishRunIfDone', () => {
  it('sends nothing while the run still has jobs to go (Postgres UPDATE gives [[], 0])', async () => {
    const events = { emitBatchEvent: jest.fn(), publishRunEvent: jest.fn() };
    const lifecycle = new BatchRunLifecycleService(
      {} as never,
      { query: jest.fn().mockResolvedValue([[], 0]) } as never,
      events as never,
      noCredit as never,
    );
    await lifecycle.finishRunIfDone('run-1');
    expect(events.emitBatchEvent).not.toHaveBeenCalled();
    expect(events.publishRunEvent).not.toHaveBeenCalled();
  });

  it('reads the finished run from the [rows, count] result', async () => {
    const events = { emitBatchEvent: jest.fn(), publishRunEvent: jest.fn() };
    const finished = {
      total_jobs: 2,
      completed_jobs: 2,
      failed_jobs: 0,
      status: 'completed',
      user_id: 'user-a',
      completed_at: new Date(),
      duration_ms: 4000,
    };
    const lifecycle = new BatchRunLifecycleService(
      {} as never,
      { query: jest.fn().mockResolvedValue([[finished], 1]) } as never,
      events as never,
      noCredit as never,
    );
    await lifecycle.finishRunIfDone('run-1');
    expect(events.publishRunEvent).toHaveBeenCalledWith(
      'user-a',
      TAILORING_RUN_SSE_EVENTS.RUN_COMPLETED,
      expect.objectContaining({
        status: 'completed',
        summary: { total: 2, succeeded: 2, failed: 0 },
        totalDurationMs: 4000,
      }),
    );
  });

  it.each([
    ['all failed', { completed_jobs: 0, failed_jobs: 2, status: 'failed' }, 1],
    [
      'all cancelled',
      { completed_jobs: 0, failed_jobs: 0, status: 'cancelled' },
      1,
    ],
    [
      'one finished',
      { completed_jobs: 1, failed_jobs: 1, status: 'partial' },
      0,
    ],
  ])(
    '%s → batch-run refund called %i time(s)',
    async (_label, counts, refunds) => {
      const credit = { refund: jest.fn() };
      const finished = {
        total_jobs: 2,
        user_id: 'user-a',
        completed_at: new Date(),
        duration_ms: 1,
        ...counts,
      };
      const lifecycle = new BatchRunLifecycleService(
        {} as never,
        { query: jest.fn().mockResolvedValue([[finished], 1]) } as never,
        { emitBatchEvent: jest.fn(), publishRunEvent: jest.fn() } as never,
        credit as never,
      );
      await lifecycle.finishRunIfDone('run-1');
      expect(credit.refund).toHaveBeenCalledTimes(refunds);
    },
  );
});
