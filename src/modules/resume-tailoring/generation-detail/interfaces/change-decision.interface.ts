import type { ChangeDecisionStatus } from '../enums/change-decision-status.enum';

/**
 * One saved decision (J6). `original` / `tailored` are the change's texts
 * when it was decided: a decision whose change no longer reads the same
 * (the original resume it was compared with is gone) is ignored.
 */
export interface ChangeDecision {
  status: ChangeDecisionStatus;
  editedText?: string;
  /** Edit adds a number or tool that neither line has. */
  isEditedByYou?: boolean;
  decidedAt: string;
  original: string;
  tailored: string;
}

/** `resume_generations.change_decisions`: change id → decision. */
export type ChangeDecisions = Record<string, ChangeDecision>;

/** PATCH …/changes/:changeId, validated. */
export interface ChangeDecisionRequest {
  status: ChangeDecisionStatus;
  editedText?: string;
  expectedVersion: number;
}

/** How many changes have each decision (J6), with the version to send back. */
export interface GenerationDecisionSummary {
  version: number;
  accepted: number;
  reverted: number;
  edited: number;
  pending: number;
  /** True when the downloadable resume differs from the AI's tailoring. */
  isChangedByYou: boolean;
}
