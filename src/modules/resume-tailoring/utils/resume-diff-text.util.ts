/** Word tokens (lower case, 2+ chars) of a line. */
function tokenize(text: string): Set<string> {
  return new Set(
    text
      .toLowerCase()
      .split(/\W+/)
      .filter((token) => token.length > 1),
  );
}

/** Jaccard word-overlap similarity of two lines, in [0, 1]. */
export function jaccardSimilarity(a: string, b: string): number {
  const tokensA = tokenize(a);
  const tokensB = tokenize(b);
  if (!tokensA.size && !tokensB.size) return 1;
  if (!tokensA.size || !tokensB.size) return 0;
  const shared = [...tokensA].filter((token) => tokensB.has(token)).length;
  const union = new Set([...tokensA, ...tokensB]).size;
  return union > 0 ? shared / union : 0;
}

/** Target keywords present in `optimized` but not in `original` (case-insensitive). */
export function findAddedKeywords(
  original: string,
  optimized: string,
  targetKeywords: string[],
): string[] {
  const originalLower = original.toLowerCase();
  const optimizedLower = optimized.toLowerCase();
  return targetKeywords.filter(
    (keyword) =>
      optimizedLower.includes(keyword.toLowerCase()) &&
      !originalLower.includes(keyword.toLowerCase()),
  );
}
