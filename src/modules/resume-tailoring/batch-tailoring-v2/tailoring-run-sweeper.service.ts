import { Injectable, Logger, OnApplicationBootstrap } from '@nestjs/common';
import { Interval } from '@nestjs/schedule';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { BatchTailoringJob } from '../../../database/entities/batch-tailoring-job.entity';
import { BatchRunLifecycleService } from './batch-run-lifecycle.service';
import {
  STUCK_JOB_SWEEP_INTERVAL_MS,
  STUCK_JOB_SWEEP_NAME,
  STUCK_JOB_USER_MESSAGE,
  STUCK_QUEUED_JOB_AFTER_MINUTES,
  STUCK_RUNNING_JOB_AFTER_MINUTES,
} from './constants/tailoring-runs.constants';
import { RUNNING_JOB_STATES } from './constants/batch-run-sql.constants';
import type { BatchJobError } from '../interfaces/batch-job-error.interface';
import type { StuckRunJobRow } from './interfaces/stuck-run-job.interface';

const MINUTE_MS = 60_000;

/**
 * A worker that dies or hangs mid-run must not leave a job "running"
 * forever (J4). On boot and every few minutes, jobs that sat in one step,
 * or in the queue, far longer than a job can take are marked failed (no
 * credit is used: credits are recorded only for completed jobs), counted,
 * announced on both streams, and their run is finished if it was the last.
 * Idempotent across instances: each job is failed by a conditional update.
 */
@Injectable()
export class TailoringRunSweeperService implements OnApplicationBootstrap {
  private readonly logger = new Logger(TailoringRunSweeperService.name);

  constructor(
    @InjectRepository(BatchTailoringJob)
    private readonly jobRepo: Repository<BatchTailoringJob>,
    private readonly lifecycle: BatchRunLifecycleService,
  ) {}

  onApplicationBootstrap(): void {
    void this.sweepStuckJobs();
  }

  @Interval(STUCK_JOB_SWEEP_NAME, STUCK_JOB_SWEEP_INTERVAL_MS)
  async sweepStuckJobs(now: Date = new Date()): Promise<number> {
    try {
      const stuckJobs = await this.findStuckJobs(now);
      for (const job of stuckJobs) {
        await this.lifecycle.recordJobFailure(
          {
            userId: job.user_id,
            runId: job.batch_id,
            jobId: job.id,
            jobIndex: job.job_index,
            jobApplicationId: job.job_application_id,
          },
          this.stuckEnvelope(job, now),
          job.started_at,
        );
      }
      if (stuckJobs.length) {
        this.logger.warn(
          `Marked ${stuckJobs.length} stuck tailoring job(s) failed`,
        );
      }
      return stuckJobs.length;
    } catch (sweepError) {
      this.logger.error(
        'Stuck tailoring job sweep failed',
        sweepError instanceof Error ? sweepError.stack : sweepError,
      );
      return 0;
    }
  }

  private findStuckJobs(now: Date): Promise<StuckRunJobRow[]> {
    const runningBefore = new Date(
      now.getTime() - STUCK_RUNNING_JOB_AFTER_MINUTES * MINUTE_MS,
    );
    const queuedBefore = new Date(
      now.getTime() - STUCK_QUEUED_JOB_AFTER_MINUTES * MINUTE_MS,
    );
    return this.jobRepo.query(
      `SELECT bj.id, bj.batch_id, bj.job_index, bj.job_application_id,
              bj.state, bj.started_at, br.user_id
         FROM batch_tailoring_jobs bj
         JOIN batch_tailoring_runs br ON br.id = bj.batch_id
        WHERE (bj.state = ANY($1) AND bj.stage_started_at < $2)
           OR (bj.state = 'queued' AND bj.stage_started_at < $3)`,
      [[...RUNNING_JOB_STATES], runningBefore, queuedBefore],
    );
  }

  private stuckEnvelope(job: StuckRunJobRow, now: Date): BatchJobError {
    return {
      category: 'UNKNOWN',
      userMessage: STUCK_JOB_USER_MESSAGE,
      technicalDetail: `stuck-job-sweep state=${job.state}`,
      retryable: true,
      occurredAt: now.toISOString(),
    };
  }
}
