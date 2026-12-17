import type { JobStage } from '../enums/job-stage.enum';
import type {
  JobDueInterviewReminder,
  JobNextStep,
} from './job-list-item.interface';

/** What the next-step rules need to know about one job. */
export interface JobNextStepContext {
  stage: JobStage;
  /** True only for a new offer (offer_received), not an accepted one. */
  isOfferPending: boolean;
  hasGeneration: boolean;
  hasActiveRun: boolean;
  nextInterviewAt: Date | null;
  nextInterviewId?: string | null;
  /** Reminder of that next interview, if any. */
  nextInterviewReminderAt?: Date | null;
  /** Earliest due reminder among all upcoming interviews (any of them). */
  dueInterviewReminder?: JobDueInterviewReminder | null;
  followUpDate: Date | null;
  decisionDeadline: Date | null;
  applicationDeadline: Date | null;
}

export interface JobNextStepDecision {
  nextStep: JobNextStep;
  needsYou: boolean;
  nextStepAt: Date | null;
}
