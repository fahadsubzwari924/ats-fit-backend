import { ChangeDecisionStatus } from '../enums/change-decision-status.enum';
import type { GenerationChange } from '../interfaces/generation-change.interface';
import type {
  ChangeDecision,
  ChangeDecisions,
} from '../interfaces/change-decision.interface';

/** True when the decision was made on this change as it reads now. */
export function isDecisionCurrent(
  change: GenerationChange,
  decision: ChangeDecision | undefined,
): decision is ChangeDecision {
  return (
    !!decision &&
    decision.original === change.original &&
    decision.tailored === change.tailored
  );
}

/** The text a decision puts on the resume; null when the AI's text stays. */
export function decidedTextOf(
  change: GenerationChange,
  decision: ChangeDecision | undefined,
): string | null {
  if (!isDecisionCurrent(change, decision)) return null;
  let text: string | null = null;
  if (decision.status === ChangeDecisionStatus.REVERTED) text = change.original;
  if (decision.status === ChangeDecisionStatus.EDITED) {
    text = decision.editedText ?? null;
  }
  return text === null || text === change.tailored ? null : text;
}

/**
 * Change id → the text the user's decisions put in its place ('' removes
 * the line). Changes that keep the AI's text are left out.
 */
export function buildDecidedTexts(
  changes: GenerationChange[],
  decisions: ChangeDecisions | null | undefined,
): Map<string, string> {
  const texts = new Map<string, string>();
  for (const change of changes) {
    const text = decidedTextOf(change, decisions?.[change.id]);
    if (text !== null) texts.set(change.id, text);
  }
  return texts;
}
