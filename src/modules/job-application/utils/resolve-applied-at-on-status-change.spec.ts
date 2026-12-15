import {
  ApplicationStatus,
  JobApplication,
} from '../../../database/entities/job-application.entity';
import { resolveAppliedAtOnStatusChange } from './resolve-applied-at-on-status-change';

describe('resolveAppliedAtOnStatusChange', () => {
  const savedRow = {
    status: ApplicationStatus.WISHLIST,
    applied_at: null,
  } as unknown as JobApplication;

  it('defaults to now when a saved row moves to applied without a date', () => {
    const before = Date.now();
    const d = resolveAppliedAtOnStatusChange(savedRow, {
      status: ApplicationStatus.APPLIED,
    });
    expect(d).toBeDefined();
    expect(d?.getTime()).toBeGreaterThanOrEqual(before - 1000);
    expect(d?.getTime()).toBeLessThanOrEqual(Date.now() + 1000);
  });

  it('leaves the date to the client when applied_at is sent', () => {
    expect(
      resolveAppliedAtOnStatusChange(savedRow, {
        status: ApplicationStatus.APPLIED,
        applied_at: '2026-03-01T09:00:00.000Z',
      }),
    ).toBeUndefined();
  });

  it('never overwrites an existing applied date', () => {
    const dated = {
      ...savedRow,
      applied_at: new Date('2025-12-01T00:00:00.000Z'),
    } as JobApplication;
    expect(
      resolveAppliedAtOnStatusChange(dated, {
        status: ApplicationStatus.APPLIED,
      }),
    ).toBeUndefined();
  });

  it('does not set a date for other status changes', () => {
    expect(
      resolveAppliedAtOnStatusChange(savedRow, {
        status: ApplicationStatus.SCREENING,
      }),
    ).toBeUndefined();
  });

  it('does not set a date when the status is unchanged', () => {
    const appliedNoDate = {
      ...savedRow,
      status: ApplicationStatus.APPLIED,
    } as JobApplication;
    expect(
      resolveAppliedAtOnStatusChange(appliedNoDate, {
        status: ApplicationStatus.APPLIED,
      }),
    ).toBeUndefined();
  });
});
