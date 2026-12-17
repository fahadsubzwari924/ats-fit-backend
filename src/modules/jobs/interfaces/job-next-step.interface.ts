import type { JobStage } from '../enums/job-stage.enum';
import type { JobNextStep } from './job-list-item.interface';

/** What the next-step rules need to know about one job. */
export interface JobNextStepContext {
  stage: JobStage;
  hasGeneration: boolean;
  hasActiveRun: boolean;
  nextInterviewAt: Date | null;
  followUpDate: Date | null;
  decisionDeadline: Date | null;
  applicationDeadline: Date | null;
}

export interface JobNextStepDecision {
  nextStep: JobNextStep;
  needsYou: boolean;
  nextStepAt: Date | null;
}
