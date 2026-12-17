import { ApplicationStatus } from '../../../database/entities/job-application.entity';
import {
  fitScoreOf,
  resolveFitBand,
} from '../../job-relevance/utils/fit-band.util';
import { VERDICT_BY_BAND } from '../../job-relevance/constants/fit-band.constants';
import { toWholeMatchScore } from '../../../shared/utils/whole-match-score.util';
import { jobStageOf } from '../constants/job-stage.constants';
import { resolveJobNextStep } from './job-next-step.resolver';
import { TAILORING_STAGES } from '../../resume-tailoring/constants/tailoring-stage.constants';
import { tailoringStageStep } from '../../resume-tailoring/utils/tailoring-progress.util';
import type {
  JobActiveRunRow,
  JobListRow,
} from '../interfaces/job-list-source-rows.interface';
import type {
  JobActiveRun,
  JobFitSummary,
  JobInterviewSummary,
  JobLatestGeneration,
  JobListItem,
  JobMatchScore,
  JobNoteSummary,
} from '../interfaces/job-list-item.interface';
import type { JobListItemExtras } from '../interfaces/job-list-item-extras.interface';

const NO_INTERVIEWS: JobInterviewSummary = { next: null, last: null };
const NO_NOTES: JobNoteSummary = { count: 0, latest: null };

/**
 * A check that could not run (verdict `unavailable`, score 0) or whose model
 * failed (placeholder score) has no band: the list shows no fit rather than
 * a misleading number.
 */
function toFit(row: JobListRow): JobFitSummary | null {
  if (row.fitScore === null || row.fitVerdict === null) return null;
  const source = {
    score: row.fitScore,
    verdict: row.fitVerdict,
    engine: row.fitEngine,
    techStackLabel: row.fitTechStackLabel,
  };
  const bandInfo = resolveFitBand(source);
  if (!bandInfo) return null;
  return {
    score: Math.round(fitScoreOf(source)),
    ...bandInfo,
    verdict: VERDICT_BY_BAND[bandInfo.band],
  };
}

/** Match scores as whole numbers with a band; null without an after score. */
export function toMatchScore(
  before: number | null,
  after: number | null,
): JobMatchScore | null {
  return toWholeMatchScore(before, after);
}

function toLatestGeneration(row: JobListRow): JobLatestGeneration | null {
  if (!row.generationId || !row.generationCreatedAt) return null;
  return {
    id: row.generationId,
    createdAt: row.generationCreatedAt,
    templateId: row.generationTemplateId,
    matchScore: toMatchScore(row.matchScoreBefore, row.matchScoreAfter),
    hasCoverLetter: row.hasCoverLetter === true,
    pdfDownloadedAt: row.pdfDownloadedAt ?? null,
    coverLetterGeneratedAt: row.coverLetterGeneratedAt ?? null,
    coverLetterDownloadedAt: row.coverLetterDownloadedAt ?? null,
  };
}

export function buildJobListItem(
  row: JobListRow,
  interviews: JobInterviewSummary | undefined,
  activeRun: JobActiveRunRow | undefined,
  now: Date,
  extras: JobListItemExtras = {},
): JobListItem {
  const notes = extras.notes ?? NO_NOTES;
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
      nextInterviewId: next?.id ?? null,
      nextInterviewReminderAt: next?.reminderAt ?? null,
      dueInterviewReminder: extras.dueInterviewReminder ?? null,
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
    activeRun: activeRun ? toActiveRun(activeRun) : null,
    notesCount: notes.count,
    latestNote: notes.latest,
    ...decision,
  };
}

function toActiveRun(row: JobActiveRunRow): JobActiveRun {
  return {
    batchJobId: row.batchJobId,
    runId: row.runId,
    status: row.state,
    stage: row.stage,
    step: tailoringStageStep(row.stage),
    steps: TAILORING_STAGES.length,
  };
}
