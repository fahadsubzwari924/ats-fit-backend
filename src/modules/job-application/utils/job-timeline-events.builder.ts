import type { JobApplicationInterview } from '../../../database/entities/job-application-interview.entity';
import type { JobApplicationNote } from '../../../database/entities/job-application-note.entity';
import type { JobApplicationEvent } from '../../../database/entities/job-application-event.entity';
import { InterviewOutcome } from '../enums/interview-outcome.enum';
import { JobTimelineEventKind } from '../enums/job-timeline-event-kind.enum';
import { toWholeMatchScore } from '../../../shared/utils/whole-match-score.util';
import { TIMELINE_NOTE_PREVIEW_LENGTH } from '../constants/application-tracker.constants';
import {
  INTERVIEW_STAGE_LABELS,
  TIMELINE_KIND_ORDER,
  TIMELINE_TITLES,
} from '../constants/job-timeline.constants';
import type {
  IJobTimelineEvent,
  IJobTimelineGeneration,
} from '../interfaces/job-timeline.interface';

function preview(text: string): string {
  return text.length > TIMELINE_NOTE_PREVIEW_LENGTH
    ? `${text.slice(0, TIMELINE_NOTE_PREVIEW_LENGTH)}…`
    : text;
}

function tailoredTitle(generation: IJobTimelineGeneration): string {
  const score = toWholeMatchScore(
    generation.matchScoreBefore,
    generation.matchScoreAfter,
  );
  if (score?.before !== null && score?.before !== undefined) {
    return TIMELINE_TITLES.tailoredWithScores(score.before, score.after);
  }
  if (score) return TIMELINE_TITLES.tailoredWithMatch(score.after);
  return TIMELINE_TITLES.tailored;
}

/** The generation's letter: written, then first downloaded (Q16). */
function coverLetterEvents(
  generation: IJobTimelineGeneration,
  refs: IJobTimelineEvent['refs'],
): IJobTimelineEvent[] {
  const events: IJobTimelineEvent[] = [];
  if (generation.coverLetterGeneratedAt) {
    events.push({
      id: `cover-letter:${generation.id}`,
      kind: JobTimelineEventKind.COVER_LETTER_WRITTEN,
      occurredAt: generation.coverLetterGeneratedAt,
      title: TIMELINE_TITLES.coverLetterWritten,
      refs,
    });
  }
  if (generation.coverLetterDownloadedAt) {
    events.push({
      id: `cover-letter-download:${generation.id}`,
      kind: JobTimelineEventKind.COVER_LETTER_DOWNLOADED,
      occurredAt: generation.coverLetterDownloadedAt,
      title: TIMELINE_TITLES.coverLetterDownloaded,
      refs,
    });
  }
  return events;
}

/**
 * "Tailored 75 → 94" per generation, its first PDF download (Q16), and its
 * cover letter written / downloaded.
 */
export function buildGenerationEvents(
  generations: IJobTimelineGeneration[],
): IJobTimelineEvent[] {
  return generations.flatMap((generation) => [
    ...resumeEvents(generation),
    ...coverLetterEvents(generation, generationRefs(generation)),
  ]);
}

function generationRefs(
  generation: IJobTimelineGeneration,
): IJobTimelineEvent['refs'] {
  return {
    generationId: generation.id,
    matchScore: toWholeMatchScore(
      generation.matchScoreBefore,
      generation.matchScoreAfter,
    ),
  };
}

function resumeEvents(generation: IJobTimelineGeneration): IJobTimelineEvent[] {
  const refs = generationRefs(generation);
  const tailored: IJobTimelineEvent = {
    id: `generation:${generation.id}`,
    kind: JobTimelineEventKind.TAILORED,
    occurredAt: generation.createdAt,
    title: tailoredTitle(generation),
    refs,
  };
  if (!generation.pdfDownloadedAt) return [tailored];
  return [
    tailored,
    {
      id: `download:${generation.id}`,
      kind: JobTimelineEventKind.RESUME_DOWNLOADED,
      occurredAt: generation.pdfDownloadedAt,
      title: TIMELINE_TITLES.resumeDownloaded,
      refs,
    },
  ];
}

/** Each interview at its date, and its reminder (skipped if cancelled). */
export function buildInterviewEvents(
  interviews: JobApplicationInterview[],
): IJobTimelineEvent[] {
  return interviews.flatMap((interview) => {
    const stageLabel =
      INTERVIEW_STAGE_LABELS[interview.stage] ?? interview.stage;
    const refs = {
      interviewId: interview.id,
      interviewStage: interview.stage,
      interviewOutcome: interview.outcome,
      scheduledAt: interview.scheduled_at ?? null,
    };
    const happened: IJobTimelineEvent = {
      id: `interview:${interview.id}`,
      kind: JobTimelineEventKind.INTERVIEW,
      occurredAt:
        interview.completed_at ??
        interview.scheduled_at ??
        interview.created_at,
      title: stageLabel,
      ...(interview.interviewer_name
        ? {
            detail: TIMELINE_TITLES.withInterviewer(interview.interviewer_name),
          }
        : {}),
      refs,
    };
    const hasReminder =
      interview.reminder_at && interview.outcome !== InterviewOutcome.CANCELLED;
    if (!hasReminder) return [happened];
    return [
      {
        id: `reminder:${interview.id}`,
        kind: JobTimelineEventKind.INTERVIEW_REMINDER,
        occurredAt: interview.reminder_at,
        title: TIMELINE_TITLES.interviewReminder(stageLabel),
        refs,
      },
      happened,
    ];
  });
}

export function buildNoteEvents(
  notes: JobApplicationNote[],
): IJobTimelineEvent[] {
  return notes.map((note) => ({
    id: `note:${note.id}`,
    kind: JobTimelineEventKind.NOTE_ADDED,
    occurredAt: note.created_at,
    title: TIMELINE_TITLES.noteAdded,
    detail: preview(note.body),
    refs: { noteId: note.id },
  }));
}

/** The user's own update (Q14): their title and note, at their date. */
export function buildUpdateEvent(
  event: JobApplicationEvent,
): IJobTimelineEvent {
  return {
    id: `update:${event.id}`,
    kind: JobTimelineEventKind.UPDATE,
    occurredAt: event.occurred_at,
    title: event.title,
    ...(event.note ? { detail: event.note } : {}),
    refs: { eventId: event.id },
  };
}

/** Oldest first; same time → TIMELINE_KIND_ORDER, then id. */
export function sortTimelineEvents(
  events: IJobTimelineEvent[],
): IJobTimelineEvent[] {
  return [...events].sort(
    (a, b) =>
      a.occurredAt.getTime() - b.occurredAt.getTime() ||
      TIMELINE_KIND_ORDER.indexOf(a.kind) -
        TIMELINE_KIND_ORDER.indexOf(b.kind) ||
      a.id.localeCompare(b.id),
  );
}
