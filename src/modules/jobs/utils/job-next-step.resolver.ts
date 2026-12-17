import { JobStage } from '../enums/job-stage.enum';
import { JobNextStepKind } from '../enums/job-next-step-kind.enum';
import { NEEDS_YOU_INTERVIEW_WINDOW_MS } from '../constants/job-list.constants';
import type { JobNextStep } from '../interfaces/job-list-item.interface';
import type {
  JobNextStepContext,
  JobNextStepDecision,
} from '../interfaces/job-next-step.interface';

function earliestDate(dates: (Date | null)[]): Date | null {
  const times = dates
    .filter((date): date is Date => date instanceof Date)
    .map((date) => date.getTime());
  return times.length ? new Date(Math.min(...times)) : null;
}

function isInterviewSoon(interviewAt: Date | null, now: Date): boolean {
  if (!interviewAt) return false;
  const msUntil = interviewAt.getTime() - now.getTime();
  return msUntil >= 0 && msUntil <= NEEDS_YOU_INTERVIEW_WINDOW_MS;
}

/** The interview's reminder time has come and the interview is ahead. */
function isReminderDue(
  reminderAt: Date | null | undefined,
  interviewAt: Date,
  now: Date,
): boolean {
  if (!reminderAt) return false;
  return (
    reminderAt.getTime() <= now.getTime() &&
    now.getTime() < interviewAt.getTime()
  );
}

function prepareInterviewStep(
  interviewAt: Date,
  interviewId: string | null | undefined,
  reminderAt: Date | null | undefined,
  now: Date,
): JobNextStep {
  const step: JobNextStep = {
    kind: JobNextStepKind.PREPARE_INTERVIEW,
    dueAt: interviewAt,
    ...(interviewId ? { interviewId } : {}),
  };
  if (!reminderAt) return step;
  return {
    ...step,
    reminderAt,
    reminderDue: isReminderDue(reminderAt, interviewAt, now),
  };
}

/**
 * "Needs you" rules in priority order (owner-approved, Q6): run in progress,
 * an interview reminder due (earliest one, any upcoming interview) or an
 * interview in the next 7 days, follow-up date reached, a new offer (not yet
 * accepted) with a decision deadline, Saved job with a tailored resume. Null when none applies.
 */
export function resolveNeedsYouStep(
  context: JobNextStepContext,
  now: Date,
): JobNextStep | null {
  if (context.stage === JobStage.CLOSED) return null;
  if (context.hasActiveRun) return { kind: JobNextStepKind.VIEW_PROGRESS };
  const dueReminder = context.dueInterviewReminder;
  if (dueReminder) {
    return prepareInterviewStep(
      dueReminder.scheduledAt,
      dueReminder.interviewId,
      dueReminder.reminderAt,
      now,
    );
  }
  const interviewAt = context.nextInterviewAt;
  if (
    interviewAt &&
    (isInterviewSoon(interviewAt, now) ||
      isReminderDue(context.nextInterviewReminderAt, interviewAt, now))
  ) {
    return prepareInterviewStep(
      interviewAt,
      context.nextInterviewId,
      context.nextInterviewReminderAt,
      now,
    );
  }
  if (context.followUpDate && context.followUpDate.getTime() <= now.getTime()) {
    return { kind: JobNextStepKind.FOLLOW_UP, dueAt: context.followUpDate };
  }
  if (context.isOfferPending && context.decisionDeadline) {
    return {
      kind: JobNextStepKind.DECIDE_OFFER,
      dueAt: context.decisionDeadline,
    };
  }
  if (context.stage === JobStage.SAVED && context.hasGeneration) {
    return { kind: JobNextStepKind.APPLY };
  }
  return null;
}

/**
 * Earliest dated thing ahead for the row. The application deadline only
 * counts while the job is Saved (it means nothing once applied). Closed jobs
 * have none.
 */
export function resolveNextStepAt(context: JobNextStepContext): Date | null {
  if (context.stage === JobStage.CLOSED) return null;
  return earliestDate([
    context.followUpDate,
    context.nextInterviewAt,
    context.decisionDeadline,
    context.stage === JobStage.SAVED ? context.applicationDeadline : null,
  ]);
}

export function resolveJobNextStep(
  context: JobNextStepContext,
  now: Date,
): JobNextStepDecision {
  const nextStepAt = resolveNextStepAt(context);
  const needsYouStep = resolveNeedsYouStep(context, now);
  if (needsYouStep) {
    return { nextStep: needsYouStep, needsYou: true, nextStepAt };
  }
  const isUntailoredSavedJob =
    context.stage === JobStage.SAVED && !context.hasGeneration;
  const kind = isUntailoredSavedJob
    ? JobNextStepKind.TAILOR
    : JobNextStepKind.WAITING;
  return { nextStep: { kind }, needsYou: false, nextStepAt };
}
