import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, Not, Repository } from 'typeorm';
import { BatchTailoringJob } from '../../../database/entities/batch-tailoring-job.entity';
import { BatchTailoringRun } from '../../../database/entities/batch-tailoring-run.entity';
import { RunEventsPublisher } from './run-events.publisher';
import { BatchRunCreditService } from './batch-run-credit.service';
import { BATCH_V2_SSE_EVENT_NAMES } from './constants/batch-tailoring-v2.constants';
import { TAILORING_RUN_SSE_EVENTS } from './constants/tailoring-runs.constants';
import {
  FINISH_RUN_SQL,
  TERMINAL_JOB_STATES,
} from './constants/batch-run-sql.constants';
import { returningRows } from './utils/returning-rows.util';
import { toRunErrorLog } from './utils/run-error-log.util';
import type { BatchJobError } from '../interfaces/batch-job-error.interface';
import type { RunJobRef } from './interfaces/tailoring-run-event.interface';
import type {
  FinishedRunRow,
  RunCounterDelta,
} from './interfaces/run-completion.interface';

/**
 * Run bookkeeping shared by the worker, the stuck-job sweep and the runs
 * endpoints: counters, failures and finishing a run (with its events).
 */
@Injectable()
export class BatchRunLifecycleService {
  private readonly logger = new Logger(BatchRunLifecycleService.name);

  constructor(
    @InjectRepository(BatchTailoringJob)
    private readonly jobRepo: Repository<BatchTailoringJob>,
    @InjectRepository(BatchTailoringRun)
    private readonly runRepo: Repository<BatchTailoringRun>,
    private readonly events: RunEventsPublisher,
    private readonly credit: BatchRunCreditService,
  ) {}

  /** Atomic `col = col + n`, so concurrent workers never race. */
  async bumpRunCounters(
    batchId: string,
    delta: RunCounterDelta,
  ): Promise<void> {
    const sets: string[] = [];
    const params: unknown[] = [batchId];
    if (delta.completed) {
      params.push(delta.completed);
      sets.push(`completed_jobs = completed_jobs + $${params.length}`);
    }
    if (delta.failed) {
      params.push(delta.failed);
      sets.push(`failed_jobs = failed_jobs + $${params.length}`);
    }
    if (!sets.length) return;
    await this.runRepo.query(
      `UPDATE batch_tailoring_runs SET ${sets.join(', ')} WHERE id = $1`,
      params,
    );
  }

  /**
   * Mark an unfinished job failed, count it, tell both streams and finish
   * the run if it was the last job. A job that already ended (e.g. the
   * sweep got there first) is left alone. No credit is ever recorded here.
   */
  async recordJobFailure(
    ref: RunJobRef,
    envelope: BatchJobError,
    startedAt: Date | null,
  ): Promise<void> {
    const completedAt = new Date();
    try {
      const outcome = await this.jobRepo.update(
        { id: ref.jobId, state: Not(In([...TERMINAL_JOB_STATES])) },
        {
          state: 'failed',
          // `text` column: JSON envelope; legacy plain strings still parse.
          error_message: JSON.stringify(envelope),
          completed_at: completedAt,
        },
      );
      if (outcome?.affected === 0) return;
    } catch (persistError) {
      this.logFailure('batch_v2.failure_persist_failed', persistError, {
        ...ref,
        originalCategory: envelope.category,
      });
    }

    await this.events.emitBatchEvent(
      ref.runId,
      BATCH_V2_SSE_EVENT_NAMES.JOB_FAILED,
      {
        batchId: ref.runId,
        jobId: ref.jobId,
        jobIndex: ref.jobIndex,
        error: envelope,
      },
    );
    this.events.publishRunEvent(
      ref.userId,
      TAILORING_RUN_SSE_EVENTS.JOB_FAILED,
      {
        runId: ref.runId,
        jobId: ref.jobId,
        jobApplicationId: ref.jobApplicationId,
        error: envelope,
        completedAt: completedAt.toISOString(),
        durationMs: startedAt
          ? completedAt.getTime() - startedAt.getTime()
          : null,
      },
    );
    // Counted after its events, so run_completed always comes last.
    await this.safely('batch_v2.bump_run_counters_failed', ref, () =>
      this.bumpRunCounters(ref.runId, { failed: 1 }),
    );
    await this.safely('batch_v2.maybe_finish_failed', ref, () =>
      this.finishRunIfDone(ref.runId),
    );
  }

  /**
   * Only the caller that flips the run to a final status (atomic UPDATE …
   * RETURNING) publishes `batch_completed` / `run_completed`.
   */
  async finishRunIfDone(runId: string): Promise<void> {
    const row = returningRows<FinishedRunRow>(
      await this.runRepo.query(FINISH_RUN_SQL, [runId]),
    )[0];
    if (!row) return;
    // Nothing finished (all failed or cancelled): the batch run comes back.
    if (row.completed_jobs === 0) await this.credit.refund(runId);
    const totalDurationMs =
      row.duration_ms == null ? null : Math.round(Number(row.duration_ms));
    const summary = {
      total: row.total_jobs,
      succeeded: row.completed_jobs,
      failed: row.failed_jobs,
    };
    await this.events.emitBatchEvent(
      runId,
      BATCH_V2_SSE_EVENT_NAMES.BATCH_COMPLETED,
      {
        batchId: runId,
        summary: { ...summary, totalProcessingTimeMs: totalDurationMs ?? 0 },
      },
    );
    if (!row.user_id) return;
    this.events.publishRunEvent(
      row.user_id,
      TAILORING_RUN_SSE_EVENTS.RUN_COMPLETED,
      {
        runId,
        status: row.status,
        summary,
        completedAt: row.completed_at
          ? new Date(row.completed_at).toISOString()
          : null,
        totalDurationMs,
      },
    );
  }

  private async safely(
    event: string,
    ref: RunJobRef,
    step: () => Promise<void>,
  ): Promise<void> {
    try {
      await step();
    } catch (stepError) {
      this.logFailure(event, stepError, { ...ref });
    }
  }

  private logFailure(
    event: string,
    error: unknown,
    context: Record<string, unknown>,
  ): void {
    this.logger.error(
      toRunErrorLog(event, error, context),
      error instanceof Error ? error.stack : undefined,
    );
  }
}
