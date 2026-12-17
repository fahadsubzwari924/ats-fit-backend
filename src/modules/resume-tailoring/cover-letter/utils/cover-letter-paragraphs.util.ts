import type { CoverLetterContent } from '../../interfaces/cover-letter.interface';
import { CoverLetterParagraph } from '../enums/cover-letter-paragraph.enum';

const bodyKey = (index: number): string =>
  `${CoverLetterParagraph.BODY}.${index + 1}`;

/**
 * Every paragraph by key, in letter order: greeting, opening, body.1 … n,
 * closing, signoff, candidateName.
 */
export function letterParagraphs(
  letter: CoverLetterContent,
): Map<string, string> {
  return new Map<string, string>([
    [CoverLetterParagraph.GREETING, letter.greeting ?? ''],
    [CoverLetterParagraph.OPENING, letter.opening ?? ''],
    ...(letter.body ?? []).map((text, index): [string, string] => [
      bodyKey(index),
      text,
    ]),
    [CoverLetterParagraph.CLOSING, letter.closing ?? ''],
    [CoverLetterParagraph.SIGNOFF, letter.signoff ?? ''],
    [CoverLetterParagraph.CANDIDATE_NAME, letter.candidateName ?? ''],
  ]);
}

/**
 * Keys whose text differs from the letter as written. A body paragraph
 * added or removed by the user counts as edited.
 */
export function editedParagraphKeys(
  original: CoverLetterContent,
  current: CoverLetterContent,
): string[] {
  const before = letterParagraphs(original);
  const after = letterParagraphs(current);
  const keys = [...new Set([...after.keys(), ...before.keys()])];
  return keys.filter((key) => before.get(key) !== after.get(key));
}

/** The paragraphs that say something: opening, body, closing. */
export function letterProse(letter: CoverLetterContent): string {
  return [letter.opening, ...(letter.body ?? []), letter.closing]
    .filter(Boolean)
    .join('\n\n');
}

/** Words in the opening, body and closing (greeting and sign-off left out). */
export function countLetterWords(letter: CoverLetterContent): number {
  const words = letterProse(letter).trim().split(/\s+/);
  return words[0] === '' ? 0 : words.length;
}

/** The current letter with the edited fields replaced (body as one list). */
export function applyLetterEdit(
  current: CoverLetterContent,
  edit: Partial<CoverLetterContent>,
): CoverLetterContent {
  return {
    greeting: edit.greeting ?? current.greeting,
    opening: edit.opening ?? current.opening,
    body: edit.body ?? current.body,
    closing: edit.closing ?? current.closing,
    signoff: edit.signoff ?? current.signoff,
    candidateName: edit.candidateName ?? current.candidateName,
  };
}
