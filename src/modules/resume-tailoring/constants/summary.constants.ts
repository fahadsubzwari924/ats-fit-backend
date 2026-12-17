/**
 * One sentence of a summary: text up to . ! or ? that is followed by a
 * space or the end. A period inside a token ("Node.js", "99.9%") doesn't
 * end a sentence.
 */
export const SENTENCE_PATTERN = /.+?[.!?]+(?=\s|$)/g;
