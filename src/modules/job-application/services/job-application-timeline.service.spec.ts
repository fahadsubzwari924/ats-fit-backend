import { Repository } from 'typeorm';
import {
  ApplicationStatus,
  JobApplication,
} from '../../../database/entities/job-application.entity';
import { JobApplicationInterview } from '../../../database/entities/job-application-interview.entity';
import { JobApplicationNote } from '../../../database/entities/job-application-note.entity';
import { JobApplicationEvent } from '../../../database/entities/job-application-event.entity';
import { ResumeGeneration } from '../../../database/entities/resume-generations.entity';
import { InterviewStage } from '../enums/interview-stage.enum';
import { InterviewOutcome } from '../enums/interview-outcome.enum';
import { JobTimelineEventKind } from '../enums/job-timeline-event-kind.enum';
import { JobApplicationTimelineService } from './job-application-timeline.service';

const at = (iso: string): Date => new Date(iso);
const repo = <T>(rows: T[]): Repository<T> =>
  ({ find: jest.fn(() => Promise.resolve(rows)) }) as unknown as Repository<T>;

describe('JobApplicationTimelineService', () => {
  const owner = 'owner-1';
  const job = {
    id: 'job-1',
    user_id: owner,
    created_at: at('2026-11-20T10:00:00Z'),
    resume_generation_id: 'gen-1',
    status_history: [
      {
        id: 'h1',
        from: null,
        to: ApplicationStatus.WISHLIST,
        changed_at: '2026-11-20T10:00:00Z',
      },
      {
        from: ApplicationStatus.WISHLIST,
        to: ApplicationStatus.WISHLIST,
        changed_at: '2026-11-21T09:00:00Z',
        note: 'tailored',
      },
      {
        id: 'h2',
        from: ApplicationStatus.WISHLIST,
        to: ApplicationStatus.APPLIED,
        changed_at: '2026-12-01T18:00:00Z',
        effective_at: '2026-11-27T09:00:00Z',
      },
    ],
  } as unknown as JobApplication;

  const build = (): JobApplicationTimelineService => {
    const jobRepository = {
      findOne: jest.fn(({ where }: { where: { user_id: string } }) =>
        Promise.resolve(where.user_id === owner ? job : null),
      ),
    } as unknown as Repository<JobApplication>;
    return new JobApplicationTimelineService(
      jobRepository,
      repo<JobApplicationInterview>([
        {
          id: 'i1',
          stage: InterviewStage.TECHNICAL,
          outcome: InterviewOutcome.PENDING,
          scheduled_at: at('2026-12-16T15:00:00Z'),
          reminder_at: at('2026-12-15T09:00:00Z'),
          interviewer_name: 'Sam',
          created_at: at('2026-12-02T00:00:00Z'),
        } as JobApplicationInterview,
      ]),
      repo<JobApplicationNote>([
        {
          id: 'n1',
          body: 'Ask about on-call',
          created_at: at('2026-12-03T08:00:00Z'),
        } as JobApplicationNote,
      ]),
      repo<JobApplicationEvent>([
        {
          id: 'e1',
          title: 'Recruiter called',
          note: 'Next week',
          occurred_at: at('2026-12-02T12:00:00Z'),
        } as JobApplicationEvent,
      ]),
      repo<ResumeGeneration>([
        {
          id: 'gen-1',
          created_at: at('2026-11-21T09:00:00Z'),
          matchScoreBefore: 74.6,
          matchScoreAfter: 93.8,
          pdf_downloaded_at: at('2026-11-21T09:05:00Z'),
        } as ResumeGeneration,
      ]),
    );
  };

  it('returns every kind of event, oldest first', async () => {
    const timeline = await build().getTimeline('job-1', owner);
    expect(timeline.events.map((event) => [event.kind, event.title])).toEqual([
      [JobTimelineEventKind.SAVED, 'Saved'],
      [JobTimelineEventKind.TAILORED, 'Tailored 75 → 94'],
      [JobTimelineEventKind.RESUME_DOWNLOADED, 'Tailored resume downloaded'],
      [JobTimelineEventKind.STATUS_CHANGED, 'Applied'],
      [JobTimelineEventKind.UPDATE, 'Recruiter called'],
      [JobTimelineEventKind.NOTE_ADDED, 'Note added'],
      [
        JobTimelineEventKind.INTERVIEW_REMINDER,
        'Reminder: Technical interview',
      ],
      [JobTimelineEventKind.INTERVIEW, 'Technical interview'],
    ]);
  });

  it('dates a status change by its effective date and keeps when it was recorded', async () => {
    const timeline = await build().getTimeline('job-1', owner);
    const applied = timeline.events.find(
      (event) => event.kind === JobTimelineEventKind.STATUS_CHANGED,
    );
    expect(applied).toMatchObject({
      id: 'status:h2',
      occurredAt: at('2026-11-27T09:00:00Z'),
      refs: {
        statusFrom: ApplicationStatus.WISHLIST,
        statusTo: ApplicationStatus.APPLIED,
        recordedAt: at('2026-12-01T18:00:00Z'),
      },
    });
    const tailored = timeline.events.find(
      (event) => event.kind === JobTimelineEventKind.TAILORED,
    );
    expect(tailored?.refs).toMatchObject({
      generationId: 'gen-1',
      matchScore: { before: 75, after: 94, delta: 19 },
    });
  });

  it("another user's job is 404", async () => {
    await expect(
      build().getTimeline('job-1', 'stranger'),
    ).rejects.toMatchObject({ status: 404 });
  });
});
