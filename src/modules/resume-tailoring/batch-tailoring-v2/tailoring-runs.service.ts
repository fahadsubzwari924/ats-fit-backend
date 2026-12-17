import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { BatchTailoringJob } from '../../../database/entities/batch-tailoring-job.entity';
import { BatchTailoringRun } from '../../../database/entities/batch-tailoring-run.entity';
import {
  ConflictException,
  NotFoundException,
} from '../../../shared/exceptions/custom-http-exceptions';
import { ERROR_CODES } from '../../../shared/constants/error-codes';
import type { UserContext as AuthUserContext } from '../../auth/types/user-context.type';
import type { UserContext as ResumeUserContext } from '../interfaces/user-context.interface';
import type { BatchJobRetryResponseDto } from '../dtos/batch-job-retry.dto';
import { BatchTailoringV2Service } from './batch-tailoring-v2.service';
import { BatchRunLifecycleService } from './batch-run-lifecycle.service';
import { RunEventsPublisher } from './run-events.publisher';
import { BatchRunSnapshotBuilder } from './batch-run-snapshot.builder';
import { TailoringRunQuotaService } from './tailoring-run-quota.service';
import { TailoringRunJobsResolver } from './tailoring-run-jobs.resolver';
import { ResumeReadTrayRepository } from './repositories/resume-read-tray.repository';
import { TAILORING_RUN_SSE_EVENTS } from './constants/tailoring-runs.constants';
import type { SnapshotEvent } from './interfaces/batch-sse-event.interface';
import type {
  CreateTailoringRunInput,
  CreateTailoringRunOutcome,
} from './interfaces/tailoring-run.interface';

const RUN_NOT_FOUND_MESSAGE = 'Run not found';
const RUN_JOB_NOT_FOUND_MESSAGE = 'Job not found in this run';
const JOB_NOT_CANCELLABLE_MESSAGE =
  'Only a job that is still waiting in the queue can be removed.';

/**
 * Tailoring runs (J4): batch v2 generalised to 1–3 jobs. A run of one is a
 * batch of one; the same tables, queue and worker do the work. Every
 * method is scoped to the caller's own runs (404 otherwise).
 */
@Injectable()
export class TailoringRunsService {
  constructor(
    @InjectRepository(BatchTailoringRun)
    private readonly runRepo: Repository<BatchTailoringRun>,
    @InjectRepository(BatchTailoringJob)
    private readonly jobRepo: Repository<BatchTailoringJob>,
    private readonly batchService: BatchTailoringV2Service,
    private readonly lifecycle: BatchRunLifecycleService,
    private readonly events: RunEventsPublisher,
    private readonly snapshotBuilder: BatchRunSnapshotBuilder,
    private readonly quota: TailoringRunQuotaService,
    private readonly jobsResolver: TailoringRunJobsResolver,
    private readonly resumeReads: ResumeReadTrayRepository,
  ) {}

  /**
   * Checks plan and credits, saves pasted jobs as jobs, then queues the run.
   * A low-fit job (not acknowledged) returns the warning and queues nothing.
   */
  async createRun(
    input: CreateTailoringRunInput,
  ): Promise<CreateTailoringRunOutcome> {
    const { userContext } = input;
    await this.quota.assertCanTailor(userContext, input.jobs.length);
    await this.batchService.assertTemplateExists(input.templateId);
    const jobs = await this.jobsResolver.resolve(userContext, input.jobs);

    const outcome = await this.batchService.enqueueBatch({
      userContext: userContext as unknown as ResumeUserContext,
      jobs,
      templateId: input.templateId,
      acknowledgeLowFit: input.acknowledgeLowFit,
    });
    if (outcome.kind === 'low_fit_warning') {
      return {
        kind: 'low_fit_warning',
        jobs: outcome.jobs.map(({ jobIndex, relevance }) => ({
          jobIndex,
          jobApplicationId: jobs[jobIndex].jobApplicationId,
          relevance,
        })),
      };
    }

    await this.quota.recordBatchRun(userContext, jobs.length, outcome.batchId);
    const userId = userContext.userId ?? '';
    const run = await this.getRun(outcome.batchId, userId);
    this.events.publishRunEvent(userId, TAILORING_RUN_SSE_EVENTS.RUN_CREATED, {
      run: { kind: 'tailoring', id: run.runId, ...run },
    });
    return { kind: 'enqueued', runId: outcome.batchId, jobs: outcome.jobs };
  }

  async getRun(runId: string, userId: string): Promise<SnapshotEvent> {
    const run = await this.findOwnRun(runId, userId);
    const [snapshot] = await this.snapshotBuilder.build([run], userId);
    return snapshot;
  }

  /** Removes a job still waiting in the queue; nothing is charged. */
  async cancelQueuedJob(
    runId: string,
    jobId: string,
    userId: string,
  ): Promise<void> {
    await this.findOwnRun(runId, userId);
    const job = await this.findRunJob(runId, jobId);
    const outcome = await this.jobRepo.update(
      { id: jobId, batch_id: runId, state: 'queued' },
      {
        state: 'cancelled',
        completed_at: new Date(),
        stage_started_at: new Date(),
      },
    );
    if (outcome.affected === 0) {
      throw new ConflictException(
        JOB_NOT_CANCELLABLE_MESSAGE,
        ERROR_CODES.JOB_NOT_CANCELLABLE,
      );
    }
    // The worker skips the cancelled row when its queue entry comes up.
    await this.runRepo.query(
      `UPDATE batch_tailoring_runs SET total_jobs = total_jobs - 1 WHERE id = $1`,
      [runId],
    );
    this.events.publishRunEvent(
      userId,
      TAILORING_RUN_SSE_EVENTS.JOB_CANCELLED,
      { runId, jobId, jobApplicationId: job.job_application_id },
    );
    await this.lifecycle.finishRunIfDone(runId);
  }

  /** Retries a failed job, after checking a credit is still left for it. */
  async retryJob(
    runId: string,
    jobId: string,
    userContext: AuthUserContext,
  ): Promise<BatchJobRetryResponseDto> {
    const userId = userContext.userId ?? '';
    const run = await this.findOwnRun(runId, userId);
    const job = await this.findRunJob(runId, jobId);
    await this.quota.assertCanTailor(userContext, 1);
    // Finishing a job in a refunded run takes its batch run again.
    if (run.batch_credit === 'refunded')
      await this.quota.assertBatchRunLeft(userContext);
    const retried = await this.batchService.retryFailedJob(
      runId,
      jobId,
      userId,
      { reopenRun: true },
    );
    this.events.publishRunEvent(userId, TAILORING_RUN_SSE_EVENTS.JOB_QUEUED, {
      runId,
      jobId,
      jobApplicationId: job.job_application_id,
      retryCount: retried.retryCount,
    });
    return retried;
  }

  /** Hides a run, or a resume read, from the tray. */
  async dismiss(id: string, userId: string): Promise<void> {
    const outcome = await this.runRepo.update(
      { id, user_id: userId },
      { dismissed_at: new Date() },
    );
    if ((outcome.affected ?? 0) > 0) return;
    if (await this.resumeReads.dismiss(id, userId)) return;
    throw new NotFoundException(RUN_NOT_FOUND_MESSAGE, ERROR_CODES.NOT_FOUND);
  }

  private async findOwnRun(
    runId: string,
    userId: string,
  ): Promise<BatchTailoringRun> {
    const run = await this.runRepo.findOne({
      where: { id: runId, user_id: userId },
    });
    if (!run) {
      throw new NotFoundException(RUN_NOT_FOUND_MESSAGE, ERROR_CODES.NOT_FOUND);
    }
    return run;
  }

  private async findRunJob(
    runId: string,
    jobId: string,
  ): Promise<BatchTailoringJob> {
    const job = await this.jobRepo.findOne({
      where: { id: jobId, batch_id: runId },
    });
    if (!job) {
      throw new NotFoundException(
        RUN_JOB_NOT_FOUND_MESSAGE,
        ERROR_CODES.NOT_FOUND,
      );
    }
    return job;
  }
}
