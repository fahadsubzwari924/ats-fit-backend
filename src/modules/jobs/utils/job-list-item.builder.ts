import { ApplicationStatus } from '../../../database/entities/job-application.entity';
import { JobRelevanceVerdict } from '../../job-relevance/enums/job-relevance-verdict.enum';
import { jobStageOf } from '../constants/job-stage.constants';
import { resolveJobNextStep } from './job-next-step.resolver';
import type {
  JobActiveRunRow,
  JobListRow,
} from '../interfaces/job-list-source-rows.interface';
import type {
  JobFitSummary,
  JobInterviewSummary,
  JobLatestGeneration,
  JobListItem,
  JobMatchScore,
} from '../interfaces/job-list-item.interface';

const NO_INTERVIEWS: JobInterviewSummary = { next: null, last: null };

function toFit(row: JobListRow): JobFitSummary | null {
  if (row.fitScore === null || row.fitVerdict === null) return null;
  // A check that could not run is stored as verdict `unavailable` (score 0);
  // the list shows no fit rather than a misleading 0.
  if (row.fitVerdict === JobRelevanceVerdict.UNAVAILABLE) return null;
  return { score: Math.round(row.fitScore), verdict: row.fitVerdict };
}

/** Match scores as whole numbers; null when the generation has no after score. */
export function toMatchScore(
  before: number | null,
  after: number | null,
): JobMatchScore | null {
  if (after === null) return null;
  const roundedAfter = Math.round(after);
  const roundedBefore = before === null ? null : Math.round(before);
  return {
    before: roundedBefore,
    after: roundedAfter,
    delta: roundedBefore === null ? null : roundedAfter - roundedBefore,
  };
}

function toLatestGeneration(row: JobListRow): JobLatestGeneration | null {
  if (!row.generationId || !row.generationCreatedAt) return null;
  return {
    id: row.generationId,
    createdAt: row.generationCreatedAt,
    templateId: row.generationTemplateId,
    matchScore: toMatchScore(row.matchScoreBefore, row.matchScoreAfter),
    hasCoverLetter: row.hasCoverLetter === true,
  };
}

export function buildJobListItem(
  row: JobListRow,
  interviews: JobInterviewSummary | undefined,
  activeRun: JobActiveRunRow | undefined,
  now: Date,
): JobListItem {
  const stage = jobStageOf(row.status);
  const { next, last } = interviews ?? NO_INTERVIEWS;
  const latestGeneration = toLatestGeneration(row);
  const decision = resolveJobNextStep(
    {
      stage,
      isOfferPending: row.status === ApplicationStatus.OFFER_RECEIVED,
      hasGeneration: latestGeneration !== null,
      hasActiveRun: activeRun !== undefined,
      nextInterviewAt: next?.scheduledAt ?? null,
      followUpDate: row.followUpDate,
      decisionDeadline: row.decisionDeadline,
      applicationDeadline: row.applicationDeadline,
    },
    now,
  );
  return {
    id: row.id,
    jobPosition: row.jobPosition,
    companyName: row.companyName,
    jobUrl: row.jobUrl,
    workMode: row.workMode,
    location: row.location,
    status: row.status,
    stage,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
    appliedAt: row.appliedAt,
    followUpDate: row.followUpDate,
    decisionDeadline: row.decisionDeadline,
    archivedAt: row.archivedAt,
    fit: toFit(row),
    latestGeneration,
    nextInterview: next,
    lastInterview: last,
    activeRun: activeRun
      ? { batchJobId: activeRun.batchJobId, status: activeRun.state }
      : null,
    ...decision,
  };
}
