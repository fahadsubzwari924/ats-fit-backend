import { TailoringQuestion } from '../../../database/entities/tailoring-session.entity';

/**
 * Applies one answer to a profile question (O7 semantics):
 * - `skip: true` or `response: null`: skipped. Not an answer, no text, still
 *   on the to-do list, never used by enrichment.
 * - non-empty text: answered (clears a previous skip).
 * - empty text or omitted: cleared, neither answered nor skipped.
 */
export function applyProfileAnswer(
  question: TailoringQuestion,
  response: string | null | undefined,
  skip?: boolean,
): void {
  if (skip === true || response === null) {
    question.userResponse = null;
    question.isAnswered = false;
    question.isSkipped = true;
    return;
  }
  const trimmed = (response ?? '').trim();
  question.userResponse = trimmed.length > 0 ? trimmed : null;
  question.isAnswered = trimmed.length > 0;
  question.isSkipped = false;
}
