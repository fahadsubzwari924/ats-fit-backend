import { ApplicationStatus } from '../../../database/entities/job-application.entity';
import { InterviewStage } from '../enums/interview-stage.enum';
import { JobTimelineEventKind } from '../enums/job-timeline-event-kind.enum';

/** Order of events that share the same time. */
export const TIMELINE_KIND_ORDER: readonly JobTimelineEventKind[] = [
  JobTimelineEventKind.SAVED,
  JobTimelineEventKind.CREATED,
  JobTimelineEventKind.STATUS_CHANGED,
  JobTimelineEventKind.TAILORED,
  JobTimelineEventKind.RESUME_DOWNLOADED,
  JobTimelineEventKind.COVER_LETTER_WRITTEN,
  JobTimelineEventKind.COVER_LETTER_DOWNLOADED,
  JobTimelineEventKind.INTERVIEW_REMINDER,
  JobTimelineEventKind.INTERVIEW,
  JobTimelineEventKind.NOTE_ADDED,
  JobTimelineEventKind.UPDATE,
];

/** Status names as the tracker shows them (wishlist is "Saved"). */
export const APPLICATION_STATUS_LABELS: Record<ApplicationStatus, string> = {
  [ApplicationStatus.WISHLIST]: 'Saved',
  [ApplicationStatus.INTERESTED]: 'Interested',
  [ApplicationStatus.APPLIED]: 'Applied',
  [ApplicationStatus.SCREENING]: 'Screening',
  [ApplicationStatus.TECHNICAL_ROUND]: 'Technical round',
  [ApplicationStatus.INTERVIEWED]: 'Interviewed',
  [ApplicationStatus.OFFER_RECEIVED]: 'Offer received',
  [ApplicationStatus.ACCEPTED]: 'Offer accepted',
  [ApplicationStatus.OFFER_DECLINED]: 'Offer declined',
  [ApplicationStatus.REJECTED]: 'Rejected',
  [ApplicationStatus.WITHDRAWN]: 'Withdrawn',
};

/** Statuses a job is "saved" in rather than "added as …". */
export const SAVED_STATUSES: readonly ApplicationStatus[] = [
  ApplicationStatus.WISHLIST,
  ApplicationStatus.INTERESTED,
];

export const INTERVIEW_STAGE_LABELS: Record<InterviewStage, string> = {
  [InterviewStage.RECRUITER_SCREEN]: 'Recruiter screen',
  [InterviewStage.HR_SCREEN]: 'HR screen',
  [InterviewStage.TAKE_HOME]: 'Take-home task',
  [InterviewStage.TECHNICAL]: 'Technical interview',
  [InterviewStage.SYSTEM_DESIGN]: 'System design interview',
  [InterviewStage.BEHAVIORAL]: 'Behavioral interview',
  [InterviewStage.HIRING_MANAGER]: 'Hiring manager interview',
  [InterviewStage.ONSITE_LOOP]: 'Onsite loop',
  [InterviewStage.FINAL]: 'Final interview',
  [InterviewStage.OTHER]: 'Interview',
};

export const TIMELINE_TITLES = {
  saved: 'Saved',
  addedAs: (statusLabel: string): string => `Added as ${statusLabel}`,
  tailoredWithScores: (before: number, after: number): string =>
    `Tailored ${before} → ${after}`,
  tailoredWithMatch: (after: number): string => `Tailored · match ${after}`,
  tailored: 'Tailored resume',
  /** Q16: "ready", never "sent". */
  resumeDownloaded: 'Tailored resume downloaded',
  coverLetterWritten: 'Cover letter written',
  /** Q16: "ready", never "sent". */
  coverLetterDownloaded: 'Cover letter downloaded',
  interviewReminder: (stageLabel: string): string => `Reminder: ${stageLabel}`,
  noteAdded: 'Note added',
  withInterviewer: (name: string): string => `With ${name}`,
} as const;
