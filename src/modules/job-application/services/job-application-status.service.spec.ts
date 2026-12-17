import { DataSource } from 'typeorm';
import {
  ApplicationStatus,
  JobApplication,
} from '../../../database/entities/job-application.entity';
import { JobApplicationStatusService } from './job-application-status.service';
import { ConflictException } from '../../../shared/exceptions/custom-http-exceptions';
import { STATUS_UNDO_WINDOW_MS } from '../constants/application-tracker.constants';

describe('JobApplicationStatusService', () => {
  const userId = 'aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee';
  const otherUserId = 'ffffffff-bbbb-4ccc-8ddd-eeeeeeeeeeee';
  const jobId = '99999999-2222-4333-8444-555555555555';
  const followUp = new Date('2026-12-01T09:00:00.000Z');
  const savedEntry = {
    from: null,
    to: ApplicationStatus.WISHLIST,
    changed_at: '2026-11-01T00:00:00.000Z',
    changed_by_user_id: userId,
  };

  let stored: JobApplication | null;
  let service: JobApplicationStatusService;

  const savedJob = (): JobApplication =>
    ({
      id: jobId,
      user_id: userId,
      status: ApplicationStatus.WISHLIST,
      applied_at: null,
      follow_up_date: followUp,
      status_history: [savedEntry],
    }) as unknown as JobApplication;

  beforeEach(() => {
    stored = savedJob();
    const repository = {
      findOne: jest.fn(({ where }: { where: { user_id: string } }) =>
        Promise.resolve(
          stored && where.user_id === stored.user_id
            ? structuredClone(stored)
            : null,
        ),
      ),
      save: jest.fn((row: JobApplication) => {
        stored = structuredClone(row);
        return Promise.resolve(row);
      }),
    };
    const manager = { getRepository: () => repository };
    const dataSource = {
      transaction: (work: (m: typeof manager) => Promise<unknown>) =>
        work(manager),
    } as unknown as DataSource;
    service = new JobApplicationStatusService(dataSource);
  });

  it('marks applied with the chosen date as effective_at and a follow-up', async () => {
    const now = new Date('2026-12-17T10:00:00.000Z');
    const job = await service.changeStatus(
      jobId,
      userId,
      {
        status: ApplicationStatus.APPLIED,
        applied_at: '2026-11-27T09:00:00.000Z',
        follow_up_date: '2026-12-04T09:00:00.000Z',
      },
      now,
    );

    expect(job.status).toBe(ApplicationStatus.APPLIED);
    expect(job.applied_at.toISOString()).toBe('2026-11-27T09:00:00.000Z');
    expect(job.follow_up_date.toISOString()).toBe('2026-12-04T09:00:00.000Z');
    const entry = job.status_history[1];
    expect(entry).toMatchObject({
      from: ApplicationStatus.WISHLIST,
      to: ApplicationStatus.APPLIED,
      changed_at: now.toISOString(),
      effective_at: '2026-11-27T09:00:00.000Z',
      changed_by_user_id: userId,
      undo: { applied_at: null, follow_up_date: followUp.toISOString() },
    });
    expect(entry.id).toEqual(expect.any(String));
  });

  it('defaults applied_at and effective_at to now when no date is sent', async () => {
    const now = new Date('2026-12-17T10:00:00.000Z');
    const job = await service.changeStatus(
      jobId,
      userId,
      { status: ApplicationStatus.APPLIED },
      now,
    );
    expect(job.applied_at).toEqual(now);
    expect(job.follow_up_date).toEqual(followUp);
    expect(job.status_history[1].effective_at).toBe(now.toISOString());
  });

  it('apply then undo leaves history and dates as before', async () => {
    const before = structuredClone(stored);
    const now = new Date('2026-12-17T10:00:00.000Z');
    await service.changeStatus(
      jobId,
      userId,
      {
        status: ApplicationStatus.APPLIED,
        applied_at: '2026-11-27T09:00:00.000Z',
        follow_up_date: null,
      },
      now,
    );
    const undone = await service.undoLastStatusChange(
      jobId,
      userId,
      new Date(now.getTime() + 30_000),
    );

    expect(undone.status).toBe(before.status);
    expect(undone.applied_at).toBeNull();
    expect(undone.follow_up_date).toEqual(before.follow_up_date);
    expect(undone.status_history).toEqual(before.status_history);
  });

  it('refuses undo after the window with 409 window_passed', async () => {
    const now = new Date('2026-12-17T10:00:00.000Z');
    await service.changeStatus(
      jobId,
      userId,
      { status: ApplicationStatus.APPLIED },
      now,
    );
    const late = new Date(now.getTime() + STATUS_UNDO_WINDOW_MS + 1);

    await expect(
      service.undoLastStatusChange(jobId, userId, late),
    ).rejects.toMatchObject({
      status: 409,
      response: { errorCode: 'ERR_STATUS_UNDO_WINDOW_PASSED' },
    });
    expect(stored.status).toBe(ApplicationStatus.APPLIED);
  });

  it('refuses undo with nothing to undo (409), including a second undo', async () => {
    await expect(
      service.undoLastStatusChange(jobId, userId),
    ).rejects.toBeInstanceOf(ConflictException);

    const now = new Date();
    await service.changeStatus(
      jobId,
      userId,
      { status: ApplicationStatus.APPLIED },
      now,
    );
    await service.undoLastStatusChange(jobId, userId, now);
    await expect(
      service.undoLastStatusChange(jobId, userId, now),
    ).rejects.toMatchObject({
      status: 409,
      response: { errorCode: 'ERR_STATUS_UNDO_NOTHING_TO_UNDO' },
    });
  });

  it("another user's job is not found", async () => {
    await expect(
      service.changeStatus(jobId, otherUserId, {
        status: ApplicationStatus.APPLIED,
      }),
    ).rejects.toMatchObject({ status: 404 });
    await expect(
      service.undoLastStatusChange(jobId, otherUserId),
    ).rejects.toMatchObject({ status: 404 });
  });

  it('only updates dates when the status is unchanged (no history entry)', async () => {
    const job = await service.changeStatus(jobId, userId, {
      status: ApplicationStatus.WISHLIST,
      follow_up_date: null,
    });
    expect(job.follow_up_date).toBeNull();
    expect(job.status_history).toHaveLength(1);
  });

  it('undo is one-shot: an older change under 60 s cannot be undone after it', async () => {
    const now = new Date('2026-12-17T10:00:00.000Z');
    await service.changeStatus(
      jobId,
      userId,
      { status: ApplicationStatus.APPLIED },
      now,
    );
    await service.changeStatus(
      jobId,
      userId,
      { status: ApplicationStatus.SCREENING },
      new Date(now.getTime() + 5_000),
    );
    expect(stored.status_history[1].undo).toBeUndefined();
    expect(stored.status_history[2].undo).toBeDefined();

    const undone = await service.undoLastStatusChange(
      jobId,
      userId,
      new Date(now.getTime() + 10_000),
    );
    expect(undone.status).toBe(ApplicationStatus.APPLIED);
    await expect(
      service.undoLastStatusChange(
        jobId,
        userId,
        new Date(now.getTime() + 15_000),
      ),
    ).rejects.toMatchObject({
      status: 409,
      response: { errorCode: 'ERR_STATUS_UNDO_NOTHING_TO_UNDO' },
    });
    expect(stored.status).toBe(ApplicationStatus.APPLIED);
  });
});
