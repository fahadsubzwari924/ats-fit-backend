import {
  defaultInterviewReminderAt,
  resolveInterviewReminderAt,
} from './default-interview-reminder';

describe('interview reminders', () => {
  const interviewAt = new Date('2026-12-16T15:30:00.000Z');
  const dayBefore9 = new Date('2026-12-15T09:00:00.000Z');

  it('defaults to the day before at 09:00 UTC', () => {
    expect(defaultInterviewReminderAt(interviewAt)).toEqual(dayBefore9);
    expect(
      defaultInterviewReminderAt(new Date('2027-01-01T08:00:00.000Z')),
    ).toEqual(new Date('2026-12-31T09:00:00.000Z'));
  });

  it('uses an explicit reminder, and null turns it off', () => {
    expect(
      resolveInterviewReminderAt('2026-12-10T08:00:00.000Z', interviewAt, null),
    ).toEqual(new Date('2026-12-10T08:00:00.000Z'));
    expect(resolveInterviewReminderAt(null, interviewAt, null)).toBeNull();
  });

  it('has no reminder without an interview date', () => {
    expect(resolveInterviewReminderAt(undefined, null, null)).toBeNull();
  });

  it('keeps a stored reminder while the date is unchanged, resets it when the date moves', () => {
    const custom = new Date('2026-12-01T10:00:00.000Z');
    const previous = { scheduledAt: interviewAt, reminderAt: custom };
    expect(
      resolveInterviewReminderAt(undefined, interviewAt, previous),
    ).toEqual(custom);
    const moved = new Date('2026-12-20T15:30:00.000Z');
    expect(resolveInterviewReminderAt(undefined, moved, previous)).toEqual(
      new Date('2026-12-19T09:00:00.000Z'),
    );
  });
});
