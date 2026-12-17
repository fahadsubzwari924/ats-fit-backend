import {
  ApplicationStatus,
  JobApplication,
} from '../../../database/entities/job-application.entity';
import type { JobApplicationInterview } from '../../../database/entities/job-application-interview.entity';
import { InterviewOutcome } from '../enums/interview-outcome.enum';
import { InterviewStage } from '../enums/interview-stage.enum';
import { JobTimelineEventKind } from '../enums/job-timeline-event-kind.enum';
import { buildStatusEvents } from './job-timeline-status-events.builder';
import {
  buildGenerationEvents,
  buildInterviewEvents,
  buildNoteEvents,
  sortTimelineEvents,
} from './job-timeline-events.builder';
import type { JobApplicationNote } from '../../../database/entities/job-application-note.entity';

describe('timeline event builders', () => {
  it('a job created as applied reads "Added as Applied"', () => {
    const [event] = buildStatusEvents({
      created_at: new Date('2026-12-01'),
      status_history: [
        {
          from: null,
          to: ApplicationStatus.APPLIED,
          changed_at: '2026-12-01T00:00:00Z',
        },
      ],
    } as unknown as JobApplication);
    expect(event).toMatchObject({
      kind: JobTimelineEventKind.CREATED,
      title: 'Added as Applied',
    });
  });

  it('a job without history gets a saved event from created_at', () => {
    const createdAt = new Date('2026-12-01T00:00:00Z');
    expect(
      buildStatusEvents({
        created_at: createdAt,
        status_history: null,
      } as unknown as JobApplication),
    ).toEqual([
      expect.objectContaining({
        kind: JobTimelineEventKind.SAVED,
        occurredAt: createdAt,
      }),
    ]);
  });

  it('generation without a before score; no download event until downloaded', () => {
    const events = buildGenerationEvents([
      {
        id: 'g',
        createdAt: new Date(),
        matchScoreBefore: null,
        matchScoreAfter: 88.2,
        pdfDownloadedAt: null,
        coverLetterGeneratedAt: null,
        coverLetterDownloadedAt: null,
      },
    ]);
    expect(events.map((event) => event.title)).toEqual(['Tailored · match 88']);
  });

  it('adds the cover letter written and first downloaded (ready, not sent)', () => {
    const written = new Date('2026-12-02T10:00:00Z');
    const downloaded = new Date('2026-12-03T10:00:00Z');
    const events = buildGenerationEvents([
      {
        id: 'g',
        createdAt: new Date('2026-12-01T10:00:00Z'),
        matchScoreBefore: 70,
        matchScoreAfter: 90,
        pdfDownloadedAt: null,
        coverLetterGeneratedAt: written,
        coverLetterDownloadedAt: downloaded,
      },
    ]);
    expect(events.slice(1)).toEqual([
      expect.objectContaining({
        id: 'cover-letter:g',
        kind: JobTimelineEventKind.COVER_LETTER_WRITTEN,
        occurredAt: written,
        title: 'Cover letter written',
        refs: expect.objectContaining({ generationId: 'g' }),
      }),
      expect.objectContaining({
        id: 'cover-letter-download:g',
        kind: JobTimelineEventKind.COVER_LETTER_DOWNLOADED,
        occurredAt: downloaded,
        title: 'Cover letter downloaded',
      }),
    ]);
    expect(events.map((event) => event.title).join(' ')).not.toMatch(/sent/i);
  });

  it('skips reminders of cancelled interviews', () => {
    const events = buildInterviewEvents([
      {
        id: 'i',
        stage: InterviewStage.HR_SCREEN,
        outcome: InterviewOutcome.CANCELLED,
        scheduled_at: new Date('2026-12-20T10:00:00Z'),
        reminder_at: new Date('2026-12-19T09:00:00Z'),
        created_at: new Date('2026-12-01T00:00:00Z'),
      } as JobApplicationInterview,
    ]);
    expect(events.map((event) => event.kind)).toEqual([
      JobTimelineEventKind.INTERVIEW,
    ]);
  });

  it('shortens long notes in the detail', () => {
    const [event] = buildNoteEvents([
      {
        id: 'n',
        body: 'x'.repeat(300),
        created_at: new Date(),
      } as JobApplicationNote,
    ]);
    expect(event.detail).toHaveLength(281);
  });

  it('orders same-time events by kind', () => {
    const time = new Date('2026-12-01T00:00:00Z');
    const sorted = sortTimelineEvents([
      {
        id: 'b',
        kind: JobTimelineEventKind.NOTE_ADDED,
        occurredAt: time,
        title: '',
        refs: {},
      },
      {
        id: 'a',
        kind: JobTimelineEventKind.SAVED,
        occurredAt: time,
        title: '',
        refs: {},
      },
    ]);
    expect(sorted.map((event) => event.id)).toEqual(['a', 'b']);
  });
});
