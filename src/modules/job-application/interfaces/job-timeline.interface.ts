import type { ApplicationStatus } from '../../../database/entities/job-application.entity';
import type { WholeMatchScore } from '../../../shared/interfaces/whole-match-score.interface';
import type { InterviewStage } from '../enums/interview-stage.enum';
import type { InterviewOutcome } from '../enums/interview-outcome.enum';
import type { JobTimelineEventKind } from '../enums/job-timeline-event-kind.enum';

/** Ids and values behind an event, so the client can link or format it. */
export interface IJobTimelineEventRefs {
  statusFrom?: ApplicationStatus | null;
  statusTo?: ApplicationStatus;
  /** When a status change was recorded (occurredAt is its effective date). */
  recordedAt?: Date;
  interviewId?: string;
  interviewStage?: InterviewStage;
  interviewOutcome?: InterviewOutcome;
  scheduledAt?: Date | null;
  generationId?: string;
  matchScore?: WholeMatchScore | null;
  noteId?: string;
  eventId?: string;
}

export interface IJobTimelineEvent {
  /** Stable per source: `<kind source>:<id>`. */
  id: string;
  kind: JobTimelineEventKind;
  occurredAt: Date;
  title: string;
  detail?: string;
  refs: IJobTimelineEventRefs;
}

export interface IJobTimeline {
  jobApplicationId: string;
  /** Oldest first; future items (an upcoming interview) come last. */
  events: IJobTimelineEvent[];
}

/** A generation as the timeline needs it (no big text columns). */
export interface IJobTimelineGeneration {
  id: string;
  createdAt: Date;
  matchScoreBefore: number | null;
  matchScoreAfter: number | null;
  pdfDownloadedAt: Date | null;
  coverLetterGeneratedAt: Date | null;
  coverLetterDownloadedAt: Date | null;
}
