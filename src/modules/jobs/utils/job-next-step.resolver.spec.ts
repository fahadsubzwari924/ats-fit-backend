import { JobStage } from '../enums/job-stage.enum';
import { JobNextStepKind } from '../enums/job-next-step-kind.enum';
import { resolveJobNextStep } from './job-next-step.resolver';
import type { JobNextStepContext } from '../interfaces/job-next-step.interface';

describe('resolveJobNextStep', () => {
  const now = new Date('2026-12-17T12:00:00Z');
  const hoursFromNow = (hours: number): Date =>
    new Date(now.getTime() + hours * 3600 * 1000);

  const context = (
    overrides: Partial<JobNextStepContext> = {},
  ): JobNextStepContext => ({
    stage: JobStage.APPLIED,
    isOfferPending: false,
    hasGeneration: false,
    hasActiveRun: false,
    nextInterviewAt: null,
    followUpDate: null,
    decisionDeadline: null,
    applicationDeadline: null,
    ...overrides,
  });

  it('1: a run in progress → view_progress', () => {
    const decision = resolveJobNextStep(context({ hasActiveRun: true }), now);
    expect(decision.needsYou).toBe(true);
    expect(decision.nextStep).toEqual({ kind: JobNextStepKind.VIEW_PROGRESS });
  });

  it('2: an interview within the next 7 days → prepare_interview with its time', () => {
    const interviewAt = hoursFromNow(24);
    const decision = resolveJobNextStep(
      context({ nextInterviewAt: interviewAt }),
      now,
    );
    expect(decision).toEqual({
      needsYou: true,
      nextStep: { kind: JobNextStepKind.PREPARE_INTERVIEW, dueAt: interviewAt },
      nextStepAt: interviewAt,
    });
  });

  it('2: rolling 7 days, not the calendar week', () => {
    expect(
      resolveJobNextStep(
        context({ nextInterviewAt: hoursFromNow(7 * 24) }),
        now,
      ).needsYou,
    ).toBe(true);
    const later = resolveJobNextStep(
      context({ nextInterviewAt: hoursFromNow(7 * 24 + 1) }),
      now,
    );
    expect(later.needsYou).toBe(false);
    expect(later.nextStep.kind).toBe(JobNextStepKind.WAITING);
  });

  it('3: follow-up date reached → follow_up; a future one does not', () => {
    const due = hoursFromNow(-2);
    expect(resolveJobNextStep(context({ followUpDate: due }), now)).toEqual({
      needsYou: true,
      nextStep: { kind: JobNextStepKind.FOLLOW_UP, dueAt: due },
      nextStepAt: due,
    });
    expect(
      resolveJobNextStep(context({ followUpDate: hoursFromNow(2) }), now)
        .needsYou,
    ).toBe(false);
  });

  it('4: an offer with a decision deadline → decide_offer', () => {
    const deadline = hoursFromNow(72);
    const decision = resolveJobNextStep(
      context({
        stage: JobStage.OFFER,
        isOfferPending: true,
        decisionDeadline: deadline,
      }),
      now,
    );
    expect(decision.needsYou).toBe(true);
    expect(decision.nextStep).toEqual({
      kind: JobNextStepKind.DECIDE_OFFER,
      dueAt: deadline,
    });
    expect(
      resolveJobNextStep(
        context({ stage: JobStage.OFFER, isOfferPending: true }),
        now,
      ).needsYou,
    ).toBe(false);
  });

  it('4: an accepted offer with a deadline does not need you', () => {
    const decision = resolveJobNextStep(
      context({
        stage: JobStage.OFFER,
        isOfferPending: false,
        decisionDeadline: hoursFromNow(72),
      }),
      now,
    );
    expect(decision.needsYou).toBe(false);
    expect(decision.nextStep.kind).toBe(JobNextStepKind.WAITING);
  });

  it('5: a Saved job with a tailored resume → apply', () => {
    const decision = resolveJobNextStep(
      context({ stage: JobStage.SAVED, hasGeneration: true }),
      now,
    );
    expect(decision.needsYou).toBe(true);
    expect(decision.nextStep).toEqual({ kind: JobNextStepKind.APPLY });
  });

  it('applies the rules in priority order', () => {
    const all = context({
      stage: JobStage.OFFER,
      isOfferPending: true,
      hasActiveRun: true,
      nextInterviewAt: hoursFromNow(5),
      followUpDate: hoursFromNow(-5),
      decisionDeadline: hoursFromNow(10),
    });
    const kindWith = (overrides: Partial<JobNextStepContext>) =>
      resolveJobNextStep({ ...all, ...overrides }, now).nextStep.kind;
    expect(kindWith({})).toBe(JobNextStepKind.VIEW_PROGRESS);
    expect(kindWith({ hasActiveRun: false })).toBe(
      JobNextStepKind.PREPARE_INTERVIEW,
    );
    expect(kindWith({ hasActiveRun: false, nextInterviewAt: null })).toBe(
      JobNextStepKind.FOLLOW_UP,
    );
    expect(
      kindWith({
        hasActiveRun: false,
        nextInterviewAt: null,
        followUpDate: null,
      }),
    ).toBe(JobNextStepKind.DECIDE_OFFER);
    expect(
      resolveJobNextStep(
        context({
          stage: JobStage.SAVED,
          hasGeneration: true,
          followUpDate: hoursFromNow(-1),
        }),
        now,
      ).nextStep.kind,
    ).toBe(JobNextStepKind.FOLLOW_UP);
  });

  it('a Saved job without a generation → tailor, not needs you', () => {
    expect(resolveJobNextStep(context({ stage: JobStage.SAVED }), now)).toEqual(
      {
        needsYou: false,
        nextStep: { kind: JobNextStepKind.TAILOR },
        nextStepAt: null,
      },
    );
  });

  it('closed jobs never need you, get waiting and no nextStepAt', () => {
    expect(
      resolveJobNextStep(
        context({
          stage: JobStage.CLOSED,
          hasActiveRun: true,
          followUpDate: hoursFromNow(-1),
          nextInterviewAt: hoursFromNow(1),
        }),
        now,
      ),
    ).toEqual({
      needsYou: false,
      nextStep: { kind: JobNextStepKind.WAITING },
      nextStepAt: null,
    });
  });

  it('nextStepAt is the earliest date; the application deadline only while Saved', () => {
    const deadline = hoursFromNow(1);
    const followUp = hoursFromNow(48);
    expect(
      resolveJobNextStep(
        context({
          stage: JobStage.SAVED,
          applicationDeadline: deadline,
          followUpDate: followUp,
        }),
        now,
      ).nextStepAt,
    ).toEqual(deadline);
    expect(
      resolveJobNextStep(
        context({ applicationDeadline: deadline, followUpDate: followUp }),
        now,
      ).nextStepAt,
    ).toEqual(followUp);
  });

  describe('interview reminders', () => {
    it('a due reminder flags prepare_interview as reminderDue', () => {
      const interviewAt = hoursFromNow(20);
      const reminderAt = hoursFromNow(-3);
      const decision = resolveJobNextStep(
        context({
          nextInterviewAt: interviewAt,
          nextInterviewReminderAt: reminderAt,
        }),
        now,
      );
      expect(decision.needsYou).toBe(true);
      expect(decision.nextStep).toEqual({
        kind: JobNextStepKind.PREPARE_INTERVIEW,
        dueAt: interviewAt,
        reminderAt,
        reminderDue: true,
      });
    });

    it('a reminder not yet due is reported but not due', () => {
      const interviewAt = hoursFromNow(72);
      const reminderAt = hoursFromNow(48);
      const decision = resolveJobNextStep(
        context({
          nextInterviewAt: interviewAt,
          nextInterviewReminderAt: reminderAt,
        }),
        now,
      );
      expect(decision.nextStep).toMatchObject({
        kind: JobNextStepKind.PREPARE_INTERVIEW,
        reminderAt,
        reminderDue: false,
      });
    });

    it('an early custom reminder makes an interview beyond 7 days need you', () => {
      const interviewAt = hoursFromNow(10 * 24);
      const decision = resolveJobNextStep(
        context({
          nextInterviewAt: interviewAt,
          nextInterviewReminderAt: hoursFromNow(-1),
        }),
        now,
      );
      expect(decision.needsYou).toBe(true);
      expect(decision.nextStep.reminderDue).toBe(true);
    });

    it('a run in progress still comes first', () => {
      const decision = resolveJobNextStep(
        context({
          hasActiveRun: true,
          nextInterviewAt: hoursFromNow(20),
          nextInterviewReminderAt: hoursFromNow(-1),
        }),
        now,
      );
      expect(decision.nextStep.kind).toBe(JobNextStepKind.VIEW_PROGRESS);
    });
  });
});
