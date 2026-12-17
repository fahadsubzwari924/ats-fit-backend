import {
  ApplicationStatus,
  JobApplication,
} from '../../../database/entities/job-application.entity';
import { appendStatusHistoryIfChanged } from './job-application-status-history.helper';

describe('appendStatusHistoryIfChanged (PUT path)', () => {
  const previous = {
    status: ApplicationStatus.WISHLIST,
    applied_at: null,
    follow_up_date: null,
    status_history: [],
  } as unknown as JobApplication;

  it('records effective_at as the resulting applied date and an undo snapshot', () => {
    const appliedAt = new Date('2026-11-27T09:00:00.000Z');
    const [entry] = appendStatusHistoryIfChanged(
      previous,
      ApplicationStatus.APPLIED,
      'user-1',
      appliedAt,
    );
    expect(entry).toMatchObject({
      from: ApplicationStatus.WISHLIST,
      to: ApplicationStatus.APPLIED,
      effective_at: appliedAt.toISOString(),
      undo: { applied_at: null, follow_up_date: null },
    });
  });

  it('adds nothing when the status is unchanged', () => {
    expect(
      appendStatusHistoryIfChanged(previous, ApplicationStatus.WISHLIST, 'u'),
    ).toEqual([]);
  });

  it('keeps the undo snapshot on the newest entry only', () => {
    const first = appendStatusHistoryIfChanged(
      previous,
      ApplicationStatus.APPLIED,
      'user-1',
    );
    const second = appendStatusHistoryIfChanged(
      { ...previous, status: ApplicationStatus.APPLIED, status_history: first },
      ApplicationStatus.SCREENING,
      'user-1',
    );
    expect(second[0].undo).toBeUndefined();
    expect(second[1].undo).toBeDefined();
  });
});
