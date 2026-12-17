import { shownMatchScoreAfter } from '../../../../shared/utils/shown-match-score.util';
import type { BatchTailoringJob } from '../../../../database/entities/batch-tailoring-job.entity';
import type { BatchTailoringRun } from '../../../../database/entities/batch-tailoring-run.entity';
import type { BatchJobResult } from '../../dtos/batch-generate.dto';
import type { MatchScoreBlock } from '../../interfaces/match-score-block.interface';
import { classifyMatchScore } from '../../services/match-score-classifier.service';
import { generateResumeFilename } from '../../../../shared/utils/resume-filename.util';
import { TAILORING_STAGES } from '../../constants/tailoring-stage.constants';
import { tailoringStageStep } from '../../utils/tailoring-progress.util';
import { toBatchJobErrorEnvelope } from './batch-job-error-envelope.mapper';
import type {
  RunJobSnapshot,
  SnapshotEvent,
} from '../interfaces/batch-sse-event.interface';

const toIso = (date: Date | null | undefined): string | null =>
  date ? date.toISOString() : null;

const elapsedMs = (
  from: Date | null | undefined,
  to: Date | null | undefined,
): number | null =>
  from && to ? Math.max(0, to.getTime() - from.getTime()) : null;

function sectionsChanged(job: BatchTailoringJob): number {
  const diff = job.resume_generation?.changes_diff as
    | { sectionsChanged?: number }
    | null
    | undefined;
  return diff?.sectionsChanged ?? 0;
}

/** The result block of a completed job, as live events and snapshots send it. */
export function toBatchJobResult(
  job: BatchTailoringJob,
  candidateName: string,
): BatchJobResult {
  const generation = job.resume_generation;
  const after = generation ? shownMatchScoreAfter(generation) : null;
  const matchScore: MatchScoreBlock | null =
    generation?.matchScoreBefore != null && after != null
      ? classifyMatchScore(generation.matchScoreBefore, after)
      : null;
  return {
    jobPosition: job.job_position,
    companyName: job.company_name,
    jobDescription: job.job_description,
    status: 'success',
    resumeGenerationId: generation?.id,
    filename: generateResumeFilename(candidateName, job.job_position),
    // Counts stored at completion match the generation detail (KB 2);
    // jobs finished before that fall back to the generation's own numbers.
    keywordsAdded:
      job.change_counts?.keywordsAdded ?? generation?.keywords_added ?? 0,
    sectionsChanged: job.change_counts?.sectionsChanged ?? sectionsChanged(job),
    bulletsChanged: job.change_counts?.bulletsChanged,
    matchScore,
    // TODO: remove after FE migration lands
    matchScoreBefore: generation?.matchScoreBefore ?? undefined,
    matchScoreAfter: after ?? undefined,
  };
}

export function toRunJobSnapshot(
  job: BatchTailoringJob,
  candidateName: string,
): RunJobSnapshot {
  const isCompleted = job.state === 'completed';
  return {
    id: job.id,
    index: job.job_index,
    jobApplicationId: job.job_application_id,
    jobPosition: job.job_position,
    companyName: job.company_name,
    state: job.state,
    stage: job.stage,
    step: tailoringStageStep(job.stage),
    steps: TAILORING_STAGES.length,
    stageStartedAt: toIso(job.stage_started_at),
    startedAt: toIso(job.started_at),
    completedAt: toIso(job.completed_at),
    durationMs: elapsedMs(job.started_at, job.completed_at),
    generationId: job.resume_generation_id,
    retryCount: job.retry_count,
    result: isCompleted ? toBatchJobResult(job, candidateName) : undefined,
    error: toBatchJobErrorEnvelope(job.error_message, job.completed_at),
  };
}

/** A run and its jobs (sorted by index) as the snapshot shows them. */
export function toRunSnapshot(
  run: BatchTailoringRun,
  jobs: BatchTailoringJob[],
  candidateName: string,
): SnapshotEvent {
  return {
    batchId: run.id,
    runId: run.id,
    totalJobs: run.total_jobs,
    completedJobs: run.completed_jobs,
    failedJobs: run.failed_jobs,
    status: run.status,
    templateId: run.template_id,
    createdAt: run.created_at.toISOString(),
    completedAt: toIso(run.completed_at),
    totalDurationMs: elapsedMs(run.created_at, run.completed_at),
    jobs: jobs.map((job) => toRunJobSnapshot(job, candidateName)),
  };
}
