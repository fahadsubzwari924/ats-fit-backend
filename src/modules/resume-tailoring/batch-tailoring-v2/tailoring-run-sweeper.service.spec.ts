import { TailoringRunSweeperService } from './tailoring-run-sweeper.service';
import {
  STUCK_QUEUED_JOB_AFTER_MINUTES,
  STUCK_RUNNING_JOB_AFTER_MINUTES,
} from './constants/tailoring-runs.constants';

describe('TailoringRunSweeperService (J4)', () => {
  const now = new Date('2026-12-17T12:00:00Z');
  const stuckRow = {
    id: 'rj-1',
    batch_id: 'run-1',
    job_index: 0,
    job_application_id: 'job-app-1',
    state: 'optimizing',
    started_at: new Date('2026-12-17T11:40:00Z'),
    user_id: 'user-a',
  };

  it('marks a job stuck in a step as failed (retryable, no credit) with its run owner', async () => {
    const jobRepo = { query: jest.fn().mockResolvedValue([stuckRow]) };
    const lifecycle = { recordJobFailure: jest.fn() };
    const sweeper = new TailoringRunSweeperService(
      jobRepo as never,
      lifecycle as never,
    );

    expect(await sweeper.sweepStuckJobs(now)).toBe(1);

    const [, params] = jobRepo.query.mock.calls[0] as [string, unknown[]];
    expect(params[1]).toEqual(
      new Date(now.getTime() - STUCK_RUNNING_JOB_AFTER_MINUTES * 60_000),
    );
    expect(params[2]).toEqual(
      new Date(now.getTime() - STUCK_QUEUED_JOB_AFTER_MINUTES * 60_000),
    );
    expect(lifecycle.recordJobFailure).toHaveBeenCalledWith(
      {
        userId: 'user-a',
        runId: 'run-1',
        jobId: 'rj-1',
        jobIndex: 0,
        jobApplicationId: 'job-app-1',
      },
      expect.objectContaining({ category: 'UNKNOWN', retryable: true }),
      stuckRow.started_at,
    );
  });

  it('never throws: a failed sweep is logged and retried next time', async () => {
    const sweeper = new TailoringRunSweeperService(
      { query: jest.fn().mockRejectedValue(new Error('db down')) } as never,
      { recordJobFailure: jest.fn() } as never,
    );
    await expect(sweeper.sweepStuckJobs(now)).resolves.toBe(0);
  });
});
