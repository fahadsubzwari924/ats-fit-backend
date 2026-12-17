/**
 * One sentence of a summary: text up to . ! or ? that is followed by a
 * space or the end. A period inside a token ("Node.js", "99.9%") doesn't
 * end a sentence.
 */
export const SENTENCE_PATTERN = /.+?[.!?]+(?=\s|$)/g;

/**
 * Tools whose names are also plain English words or letters ("go", "r").
 * In a summary they count only when written exactly as the job spells them
 * ("Go", "R") and standing alone, so "go-to" or "R&D" don't trigger a
 * fallback to the original summary.
 */
export const ENGLISH_WORD_TOOL_NAMES: ReadonlySet<string> = new Set([
  'c',
  'r',
  'd',
  'go',
  'swift',
  'rust',
  'dart',
  'ruby',
  'julia',
  'elm',
  'express',
  'spring',
  'rails',
  'chef',
  'puppet',
  'flask',
]);
