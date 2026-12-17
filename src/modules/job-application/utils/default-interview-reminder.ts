import {
  INTERVIEW_REMINDER_DAYS_BEFORE,
  INTERVIEW_REMINDER_HOUR_UTC,
} from '../constants/application-tracker.constants';

/**
 * Default reminder for an interview: the day before at 09:00 UTC. Users
 * have no time zone yet, so the hour is user-agnostic.
 */
export function defaultInterviewReminderAt(scheduledAt: Date): Date {
  return new Date(
    Date.UTC(
      scheduledAt.getUTCFullYear(),
      scheduledAt.getUTCMonth(),
      scheduledAt.getUTCDate() - INTERVIEW_REMINDER_DAYS_BEFORE,
      INTERVIEW_REMINDER_HOUR_UTC,
    ),
  );
}

/**
 * The reminder to store. An explicit `reminder_at` wins (null turns it off);
 * otherwise a new or moved interview date gets the default, and an
 * unchanged date keeps the stored reminder.
 */
export function resolveInterviewReminderAt(
  requested: string | null | undefined,
  scheduledAt: Date | null | undefined,
  previous: { scheduledAt: Date | null; reminderAt: Date | null } | null,
): Date | null {
  if (requested !== undefined) {
    return requested === null ? null : new Date(requested);
  }
  if (!scheduledAt) return null;
  const isSameDate = previous?.scheduledAt?.getTime() === scheduledAt.getTime();
  if (isSameDate) return previous.reminderAt;
  return defaultInterviewReminderAt(scheduledAt);
}
