import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { BatchTailoringJob } from '../../../database/entities/batch-tailoring-job.entity';
import { RunEventsPublisher } from './run-events.publisher';
import { TAILORING_RUN_SSE_EVENTS } from './constants/tailoring-runs.constants';
import { TAILORING_STAGES } from '../constants/tailoring-stage.constants';
import { tailoringStageStep } from '../utils/tailoring-progress.util';
import type {
  TailoringStageListener,
  TailoringStageUpdate,
} from '../interfaces/tailoring-stage.interface';
import type { RunJobRef } from './interfaces/tailoring-run-event.interface';

/**
 * Turns the pipeline's named steps into stored progress (`stage`,
 * `stage_started_at`) and `job_progress` events on the user's runs stream.
 */
@Injectable()
export class RunJobStageReporter {
  constructor(
    @InjectRepository(BatchTailoringJob)
    private readonly jobRepo: Repository<BatchTailoringJob>,
    private readonly events: RunEventsPublisher,
  ) {}

  listenerFor(ref: RunJobRef, startedAt: Date): TailoringStageListener {
    return (update) => this.report(ref, startedAt, update);
  }

  private async report(
    ref: RunJobRef,
    startedAt: Date,
    { stage, bulletsChanged }: TailoringStageUpdate,
  ): Promise<void> {
    const stageStartedAt = new Date();
    await this.jobRepo.update(
      { id: ref.jobId },
      { stage, stage_started_at: stageStartedAt },
    );
    this.events.publishRunEvent(
      ref.userId,
      TAILORING_RUN_SSE_EVENTS.JOB_PROGRESS,
      {
        runId: ref.runId,
        jobId: ref.jobId,
        jobIndex: ref.jobIndex,
        jobApplicationId: ref.jobApplicationId,
        stage,
        step: tailoringStageStep(stage),
        steps: TAILORING_STAGES.length,
        stageStartedAt: stageStartedAt.toISOString(),
        startedAt: startedAt.toISOString(),
        ...(bulletsChanged !== undefined && { bulletsChanged }),
      },
    );
  }
}
