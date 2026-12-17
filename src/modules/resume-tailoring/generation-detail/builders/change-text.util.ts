import { listNumbersInText } from '../../utils/rewrite-number-check.util';
import { findAddedKeywords } from '../../utils/resume-diff-text.util';

/** Numbers in `tailored` that `original` does not have (distinct). */
export function newNumbersIn(original: string, tailored: string): string[] {
  const known = new Set(listNumbersInText(original));
  return [...new Set(listNumbersInText(tailored))].filter(
    (number) => !known.has(number),
  );
}

/**
 * Keywords this change brought in: only those the whole resume gained, so
 * the per-change lists add up to the coverage's "added".
 */
export function keywordsBroughtIn(
  original: string,
  tailored: string,
  newlyAddedKeywords: string[],
): string[] {
  return findAddedKeywords(original, tailored, newlyAddedKeywords);
}
