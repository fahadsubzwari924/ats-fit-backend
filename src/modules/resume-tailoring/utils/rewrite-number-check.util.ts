/** Digits with optional thousands separators and decimals: 1,200 / 3.5 / 40. */
const NUMBER_PATTERN = /\d+(?:[.,]\d+)*/g;

/** "1,200" and "1200" are the same number; "3.50" and "3.5" too. */
function normalizeNumber(raw: string): string {
  const withoutThousands = raw.replace(/,(?=\d{3}\b)/g, '');
  return withoutThousands.includes('.')
    ? withoutThousands.replace(/\.?0+$/, '')
    : withoutThousands;
}

/** Every number written in digits in the text, normalized. */
export function listNumbersInText(text: string): string[] {
  return (text.match(NUMBER_PATTERN) ?? []).map(normalizeNumber);
}

/**
 * True when every number in the rewritten line already appears in one of the
 * sources (the original bullet or the user's answer). A rewrite that adds a
 * number the user never gave must not be shown or used.
 */
export function rewriteKeepsToKnownNumbers(
  rewrittenLine: string,
  sources: string[],
): boolean {
  const knownNumbers = new Set(sources.flatMap(listNumbersInText));
  return listNumbersInText(rewrittenLine).every((number) =>
    knownNumbers.has(number),
  );
}
