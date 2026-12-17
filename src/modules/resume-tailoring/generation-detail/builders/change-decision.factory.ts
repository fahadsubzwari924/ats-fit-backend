import { ChangeDecisionStatus } from '../enums/change-decision-status.enum';
import { GenerationChangeKind } from '../enums/generation-change.enum';
import { CHANGE_DECISION } from '../constants/change-decision.constants';
import type { GenerationChange } from '../interfaces/generation-change.interface';
import type {
  ChangeDecision,
  ChangeDecisionRequest,
} from '../interfaces/change-decision.interface';

/** Whole education / certificate entries: kept or restored, never edited. */
export function canEditChange(change: GenerationChange): boolean {
  return !CHANGE_DECISION.KEEP_OR_RESTORE_ONLY_PREFIXES.some((prefix) =>
    change.id.startsWith(prefix),
  );
}

/**
 * An edit that reads like the tailored text is an accept, like the original
 * a revert; any other edit is the user's text.
 */
function statusOf(
  change: GenerationChange,
  request: ChangeDecisionRequest,
  editedText: string,
): ChangeDecisionStatus {
  if (request.status !== ChangeDecisionStatus.EDITED) return request.status;
  const isRemoval = change.kind === GenerationChangeKind.REMOVED;
  if (!isRemoval && editedText === change.tailored.trim()) {
    return ChangeDecisionStatus.ACCEPTED;
  }
  if (editedText === change.original.trim()) {
    return ChangeDecisionStatus.REVERTED;
  }
  return ChangeDecisionStatus.EDITED;
}

/** The decision to store for `change`, stamped with its current texts. */
export function createChangeDecision(
  change: GenerationChange,
  request: ChangeDecisionRequest,
  isEditedByYou: (editedText: string) => boolean,
  decidedAt: Date,
): ChangeDecision {
  const editedText = request.editedText?.trim() ?? '';
  const status = statusOf(change, request, editedText);
  const base = {
    decidedAt: decidedAt.toISOString(),
    original: change.original,
    tailored: change.tailored,
  };
  if (status !== ChangeDecisionStatus.EDITED) return { status, ...base };
  return {
    status,
    editedText,
    isEditedByYou: isEditedByYou(editedText),
    ...base,
  };
}
