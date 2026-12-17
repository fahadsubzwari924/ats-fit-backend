import { KEYWORD_ALTERNATIVE_SEPARATOR } from '../constants/letter-checks.constants';

const escapeForPattern = (text: string): string =>
  text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** "Kubernetes (K8s)" → ["Kubernetes (K8s)", "Kubernetes", "K8s"]. */
function namesOf(keyword: string): string[] {
  const parts = keyword
    .split(KEYWORD_ALTERNATIVE_SEPARATOR)
    .map((part) => part.trim())
    .filter((part) => part.length > 1);
  return [keyword.trim(), ...parts].filter(Boolean);
}

/**
 * Whether the text names the keyword as a whole word, case-insensitive:
 * "Go" is not found in "good", "C++" and "Node.js" are found as written.
 */
export function mentionsKeyword(text: string, keyword: string): boolean {
  return namesOf(keyword).some((name) =>
    new RegExp(
      `(?<![a-z0-9+#])${escapeForPattern(name)}(?![a-z0-9+#])`,
      'i',
    ).test(text),
  );
}
