import { ApplicationStatus } from '../../../database/entities/job-application.entity';
import { resolveStatusUndo } from './resolve-status-undo';
import { StatusUndoRefusal } from '../enums/status-undo-refusal.enum';
import type { IJobApplicationStatusHistoryEntry } from '../interfaces/job-application-status-history.interface';

describe('resolveStatusUndo', () => {
  const userId = 'user-1';
  const now = new Date('2026-12-17T10:00:30.000Z');
  const applied: IJobApplicationStatusHistoryEntry = {
    id: 'e1',
    from: ApplicationStatus.WISHLIST,
    to: ApplicationStatus.APPLIED,
    changed_at: '2026-12-17T10:00:00.000Z',
    changed_by_user_id: userId,
    undo: { applied_at: null, follow_up_date: null },
  };

  it('picks the last status change, skipping a later tailored note', () => {
    const tailoredNote: IJobApplicationStatusHistoryEntry = {
      from: ApplicationStatus.APPLIED,
      to: ApplicationStatus.APPLIED,
      changed_at: '2026-12-17T10:00:10.000Z',
      note: 'tailored',
    };
    const decision = resolveStatusUndo([applied, tailoredNote], userId, now);
    expect(decision).toMatchObject({ canUndo: true, entryIndex: 0 });
  });

  it.each([
    ['no history', []],
    ['only the creation entry', [{ ...applied, from: null }]],
    ['an old entry without a snapshot', [{ ...applied, undo: undefined }]],
    ['a change by someone else', [{ ...applied, changed_by_user_id: 'x' }]],
  ])('nothing to undo: %s', (_label, history) => {
    expect(resolveStatusUndo(history, userId, now)).toEqual({
      canUndo: false,
      refusal: StatusUndoRefusal.NOTHING_TO_UNDO,
    });
  });

  it('window passed after 60 s', () => {
    const late = new Date('2026-12-17T10:01:00.001Z');
    expect(resolveStatusUndo([applied], userId, late)).toEqual({
      canUndo: false,
      refusal: StatusUndoRefusal.WINDOW_PASSED,
    });
  });
});
