import { Process, Processor } from '@nestjs/bull';
import { Logger } from '@nestjs/common';
import { Job } from 'bull';
import { InjectRepository } from '@nestjs/typeorm';
import { In, Not, Repository } from 'typeorm';
import { BatchTailoringJob } from '../../../database/entities/batch-tailoring-job.entity';
import { BatchTailoringRun } from '../../../database/entities/batch-tailoring-run.entity';
import { ResumeGenerationOrchestratorService } from '../services/resume-generation-orchestrator.service';
import { BatchJobErrorClassifierService } from '../services/batch-job-error-classifier.service';
import { RateLimitService } from '../../rate-limit/rate-limit.service';
import { FeatureType } from '../../../database/entities/usage-tracking.entity';
import type { UserContext as AuthUserContext } from '../../auth/types/user-context.type';
import {
  BATCH_TAILORING_V2_JOB_NAME,
  BATCH_TAILORING_V2_QUEUE,
  BATCH_V2_SSE_EVENT_NAMES,
  BATCH_V2_WORKER_CONCURRENCY,
} from './constants/batch-tailoring-v2.constants';
import { TAILORING_RUN_SSE_EVENTS } from './constants/tailoring-runs.constants';
import { TERMINAL_JOB_STATES } from './constants/batch-run-sql.constants';
import { BatchRunLifecycleService } from './batch-run-lifecycle.service';
import { RunEventsPublisher } from './run-events.publisher';
import { RunJobStageReporter } from './run-job-stage-reporter';
import type { BatchJobPayloadV2 } from './interfaces/batch-job-payload.interface';
import type { RunJobRef } from './interfaces/tailoring-run-event.interface';
import type { GeneratedResumePdf } from '../interfaces/resume-generation.interface';
import { RunJobChangeCountsService } from './run-job-change-counts.service';
import { BatchRunCreditService } from './batch-run-credit.service';

/**
 * Batch Tailoring V2 Processor — the worker behind batch v2 and tailoring
 * runs (J4). For each job it:
 *  1. Claims the row (a cancelled, swept or finished job is skipped)
 *  2. Drives the legacy states (analyzing → optimizing → finalizing) for the
 *     batch v2 stream, and the named stages (reading_job … saving) through
 *     the orchestrator's `onStage` callback for the runs stream
 *  3. Persists the outcome; only a completed job records a resume credit
 *  4. Finishes the run once its last job is done
 *
 * Queue: batch_tailoring_v2 · Job type: process_batch_job
 */
@Processor(BATCH_TAILORING_V2_QUEUE)
export class BatchTailoringV2Processor {
  private readonly logger = new Logger(BatchTailoringV2Processor.name);

  constructor(
    @InjectRepository(BatchTailoringJob)
    private readonly jobRepo: Repository<BatchTailoringJob>,
    @InjectRepository(BatchTailoringRun)
    private readonly runRepo: Repository<BatchTailoringRun>,
    private readonly orchestrator: ResumeGenerationOrchestratorService,
    private readonly lifecycle: BatchRunLifecycleService,
    private readonly events: RunEventsPublisher,
    private readonly stageReporter: RunJobStageReporter,
    private readonly rateLimitService: RateLimitService,
    private readonly errorClassifier: BatchJobErrorClassifierService,
    private readonly changeCounts: RunJobChangeCountsService,
    private readonly credit: BatchRunCreditService,
  ) {}

  @Process({
    name: BATCH_TAILORING_V2_JOB_NAME,
    concurrency: BATCH_V2_WORKER_CONCURRENCY,
  })
  async handle(job: Job<BatchJobPayloadV2>): Promise<void> {
    const data = job.data;
    const ref = this.toRef(data);
    const startedAt = new Date();

    try {
      if (!(await this.claim(data.batchJobId, startedAt))) {
        this.logger.warn(
          `Skipping batch v2 job ${data.batchJobId}: already finished or cancelled`,
        );
        return;
      }
      await this.runRepo.update(
        { id: data.batchId, status: 'queued' },
        { status: 'processing' },
      );
      await this.emitLegacy(data, BATCH_V2_SSE_EVENT_NAMES.JOB_STARTED, {
        stage: 'analyzing',
      });

      await this.jobRepo.update(
        { id: data.batchJobId },
        { state: 'optimizing' },
      );
      await this.emitLegacy(data, BATCH_V2_SSE_EVENT_NAMES.JOB_PROGRESS, {
        stage: 'optimizing',
      });

      // `acknowledgeLowFit` is the run's answer to the low-fit warning, so
      // the per-job relevance gate doesn't drop a job the user accepted.
      const result = await this.orchestrator.generateOptimizedResume({
        jobDescription: data.jobDescription,
        jobPosition: data.jobPosition,
        companyName: data.companyName,
        templateId: data.templateId,
        resumeId: data.resumeId,
        userContext: data.userContext,
        acknowledgeLowFit: data.acknowledgeLowFit,
        jobApplicationId: data.jobApplicationId,
        onStage: this.stageReporter.listenerFor(ref, startedAt),
      });

      if (result.kind !== 'pdf') {
        // The relevance gate stopped this job (low fit, not acknowledged).
        this.logEvent('batch_v2.job_low_fit', data, {
          relevanceScore: result.relevance.score,
        });
        await this.lifecycle.recordJobFailure(
          ref,
          this.errorClassifier.buildLowFitEnvelope(result.relevance.score),
          startedAt,
        );
        return;
      }

      await this.recordSuccess(data, ref, result, startedAt);
    } catch (error) {
      // The classifier never throws; unknown errors become UNKNOWN.
      const envelope = this.errorClassifier.classify(error);
      this.logger.error(
        JSON.stringify({
          event: 'batch_v2.job_failed',
          ...this.logContext(data),
          category: envelope.category,
          technicalDetail: envelope.technicalDetail,
          durationMs: Date.now() - startedAt.getTime(),
          errorName: error instanceof Error ? error.name : 'Unknown',
          errorMessage: error instanceof Error ? error.message : String(error),
        }),
        error instanceof Error ? error.stack : undefined,
      );
      await this.lifecycle.recordJobFailure(ref, envelope, startedAt);
    }
  }

  /**
   * Moves the row to `analyzing` unless it already ended. A Bull stalled
   * re-run of a half-done job is allowed to start again.
   */
  private async claim(batchJobId: string, startedAt: Date): Promise<boolean> {
    const outcome = await this.jobRepo.update(
      { id: batchJobId, state: Not(In([...TERMINAL_JOB_STATES])) },
      {
        state: 'analyzing',
        stage: null,
        stage_started_at: startedAt,
        started_at: startedAt,
      },
    );
    return outcome?.affected !== 0;
  }

  private async recordSuccess(
    data: BatchJobPayloadV2,
    ref: RunJobRef,
    result: GeneratedResumePdf,
    startedAt: Date,
  ): Promise<void> {
    await this.jobRepo.update({ id: data.batchJobId }, { state: 'finalizing' });
    await this.emitLegacy(data, BATCH_V2_SSE_EVENT_NAMES.JOB_PROGRESS, {
      stage: 'finalizing',
    });

    const changeCounts = await this.changeCounts.countsFor(
      result.resumeGenerationId,
      data.userId,
    );
    const completedAt = new Date();
    const outcome = await this.jobRepo.update(
      { id: data.batchJobId, state: Not(In([...TERMINAL_JOB_STATES])) },
      {
        state: 'completed',
        resume_generation_id: result.resumeGenerationId,
        completed_at: completedAt,
        change_counts: changeCounts,
      },
    );
    if (outcome?.affected === 0) {
      // Swept as stuck while it was still working: the job already counts
      // as failed, so it is not counted again and uses no credit.
      this.logEvent('batch_v2.completed_after_sweep', data, {
        resumeGenerationId: result.resumeGenerationId,
      });
      return;
    }

    // `pdfContent` is never sent over SSE; the FE downloads on demand via
    // `GET /resume-tailoring/download/:resumeGenerationId`.
    const jobResult = {
      jobPosition: data.jobPosition,
      companyName: data.companyName,
      jobDescription: data.jobDescription,
      status: 'success',
      resumeGenerationId: result.resumeGenerationId,
      filename: result.filename,
      optimizationConfidence: result.optimizationConfidence,
      keywordsAdded: changeCounts?.keywordsAdded ?? result.keywordsAdded,
      sectionsChanged: changeCounts?.sectionsChanged ?? result.sectionsChanged,
      bulletsChanged: changeCounts?.bulletsChanged,
      matchScore: result.matchScore,
      // TODO: remove after FE migration lands
      matchScoreBefore: result.matchScoreBefore,
      matchScoreAfter: result.matchScoreAfter,
    };
    await this.emitLegacy(data, BATCH_V2_SSE_EVENT_NAMES.JOB_COMPLETED, {
      result: jobResult,
    });
    this.events.publishRunEvent(
      data.userId,
      TAILORING_RUN_SSE_EVENTS.JOB_COMPLETED,
      {
        runId: data.batchId,
        jobId: data.batchJobId,
        jobIndex: data.jobIndex,
        jobApplicationId: data.jobApplicationId ?? null,
        generationId: result.resumeGenerationId,
        completedAt: completedAt.toISOString(),
        durationMs: completedAt.getTime() - startedAt.getTime(),
        result: jobResult,
      },
    );
    // Counted after its events: the run-finish check reads the counters, so
    // run_completed never goes out before a job's own completion event.
    await this.lifecycle.bumpRunCounters(data.batchId, { completed: 1 });
    await this.recordResumeCredit(data);
    await this.credit.chargeAgainIfRefunded(
      data.userContext as unknown as AuthUserContext,
      data.batchId,
    );
    this.logger.log(
      `Batch v2 job ${data.batchJobId} (index ${data.jobIndex}) completed successfully`,
    );

    try {
      await this.lifecycle.finishRunIfDone(data.batchId);
    } catch (finishError) {
      this.logEvent('batch_v2.maybe_finish_failed', data, {
        errorMessage: String(finishError),
      });
    }
  }

  /**
   * Each completed resume uses one credit from the shared monthly pool
   * (single tailoring draws from the same pool). Failed jobs never reach
   * this. A recording failure is logged: the user already has the resume.
   * The generation itself is linked to its job inside the orchestrator.
   */
  private async recordResumeCredit(data: BatchJobPayloadV2): Promise<void> {
    try {
      await this.rateLimitService.recordUsage(
        data.userContext as unknown as AuthUserContext,
        FeatureType.RESUME_GENERATION,
      );
    } catch (recordError) {
      this.logger.error(
        `Failed to record RESUME_GENERATION usage for batch job ${data.batchJobId}`,
        recordError instanceof Error ? recordError.stack : recordError,
      );
    }
  }

  private emitLegacy(
    data: BatchJobPayloadV2,
    eventName: string,
    extra: Record<string, unknown>,
  ): Promise<void> {
    return this.events.emitBatchEvent(data.batchId, eventName, {
      batchId: data.batchId,
      // DB UUID, stable across retries; `jobIndex` kept for older clients.
      jobId: data.batchJobId,
      jobIndex: data.jobIndex,
      ...extra,
    });
  }

  private toRef(data: BatchJobPayloadV2): RunJobRef {
    return {
      userId: data.userId,
      runId: data.batchId,
      jobId: data.batchJobId,
      jobIndex: data.jobIndex,
      jobApplicationId: data.jobApplicationId ?? null,
    };
  }

  private logContext(data: BatchJobPayloadV2): Record<string, unknown> {
    return {
      userId: data.userId,
      batchId: data.batchId,
      batchJobId: data.batchJobId,
      jobIndex: data.jobIndex,
      companyName: data.companyName,
      jobPosition: data.jobPosition,
    };
  }

  private logEvent(
    event: string,
    data: BatchJobPayloadV2,
    extra: Record<string, unknown>,
  ): void {
    this.logger.warn(
      JSON.stringify({ event, ...this.logContext(data), ...extra }),
    );
  }
}
