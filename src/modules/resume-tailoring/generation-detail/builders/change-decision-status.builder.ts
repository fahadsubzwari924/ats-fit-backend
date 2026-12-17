import { ChangeDecisionStatus } from '../enums/change-decision-status.enum';
import { GenerationChangeStatus } from '../enums/generation-change.enum';
import type { GenerationChange } from '../interfaces/generation-change.interface';
import type {
  ChangeDecisions,
  GenerationDecisionSummary,
} from '../interfaces/change-decision.interface';
import { isDecisionCurrent } from './decided-texts.builder';

const STATUS_OF: Record<ChangeDecisionStatus, GenerationChangeStatus> = {
  [ChangeDecisionStatus.ACCEPTED]: GenerationChangeStatus.ACCEPTED,
  [ChangeDecisionStatus.REVERTED]: GenerationChangeStatus.REVERTED,
  [ChangeDecisionStatus.EDITED]: GenerationChangeStatus.EDITED,
};

/** Each change with the user's decision on it (`pending` when none). */
export function withDecisionStatuses(
  changes: GenerationChange[],
  decisions: ChangeDecisions | null | undefined,
): GenerationChange[] {
  return changes.map((change) => {
    const decision = decisions?.[change.id];
    if (!isDecisionCurrent(change, decision)) return change;
    const isEdit = decision.status === ChangeDecisionStatus.EDITED;
    return {
      ...change,
      status: STATUS_OF[decision.status],
      ...(isEdit
        ? {
            editedText: decision.editedText ?? '',
            isEditedByYou: decision.isEditedByYou === true,
          }
        : {}),
    };
  });
}

/** Totals of the decisions on the listed changes, with the version. */
export function summarizeDecisions(
  changes: GenerationChange[],
  version: number,
  isChangedByYou: boolean,
): GenerationDecisionSummary {
  const count = (status: GenerationChangeStatus): number =>
    changes.filter((change) => change.status === status).length;
  return {
    version,
    accepted: count(GenerationChangeStatus.ACCEPTED),
    reverted: count(GenerationChangeStatus.REVERTED),
    edited: count(GenerationChangeStatus.EDITED),
    pending: count(GenerationChangeStatus.PENDING),
    isChangedByYou,
  };
}
