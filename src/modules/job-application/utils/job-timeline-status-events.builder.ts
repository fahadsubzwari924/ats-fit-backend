import type { JobApplication } from '../../../database/entities/job-application.entity';
import { JobTimelineEventKind } from '../enums/job-timeline-event-kind.enum';
import {
  APPLICATION_STATUS_LABELS,
  SAVED_STATUSES,
  TIMELINE_TITLES,
} from '../constants/job-timeline.constants';
import type { IJobApplicationStatusHistoryEntry } from '../interfaces/job-application-status-history.interface';
import type { IJobTimelineEvent } from '../interfaces/job-timeline.interface';

const CREATED_FALLBACK_ID = 'status:created';

function toStatusEvent(
  entry: IJobApplicationStatusHistoryEntry,
  index: number,
): IJobTimelineEvent {
  const label = APPLICATION_STATUS_LABELS[entry.to] ?? entry.to;
  const isSaved = SAVED_STATUSES.includes(entry.to);
  const base = {
    id: `status:${entry.id ?? index}`,
    occurredAt: new Date(entry.effective_at ?? entry.changed_at),
    refs: {
      statusFrom: entry.from,
      statusTo: entry.to,
      recordedAt: new Date(entry.changed_at),
    },
  };
  if (entry.from !== null) {
    return { ...base, kind: JobTimelineEventKind.STATUS_CHANGED, title: label };
  }
  if (isSaved) {
    return {
      ...base,
      kind: JobTimelineEventKind.SAVED,
      title: TIMELINE_TITLES.saved,
    };
  }
  return {
    ...base,
    kind: JobTimelineEventKind.CREATED,
    title: TIMELINE_TITLES.addedAs(label),
  };
}

/**
 * Saved / created and every status change, dated by `effective_at` (the
 * chosen applied date) when present. Same-status entries (the "tailored"
 * note) are skipped: generations have their own events. A job with no
 * creation entry gets one saved event from `created_at`.
 */
export function buildStatusEvents(job: JobApplication): IJobTimelineEvent[] {
  const history = job.status_history ?? [];
  const events = history.flatMap((entry, index) =>
    entry.from !== null && entry.from === entry.to
      ? []
      : [toStatusEvent(entry, index)],
  );
  if (history.some((entry) => entry.from === null)) return events;
  const created: IJobTimelineEvent = {
    id: CREATED_FALLBACK_ID,
    kind: JobTimelineEventKind.SAVED,
    occurredAt: job.created_at,
    title: TIMELINE_TITLES.saved,
    refs: {},
  };
  return [created, ...events];
}
