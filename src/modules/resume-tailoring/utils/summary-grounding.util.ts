import { TailoredContent } from '../interfaces/resume-extracted-keywords.interface';

/**
 * Numbers and metrics the post-LLM checks look for: plain numbers with an
 * optional %, x or k suffix, and dollar amounts. Shared by the bullet check
 * (`scrubInventedMetrics`) and the summary check so both judge the same way.
 */
const METRIC_TOKEN_PATTERN = /\d+[%xkK]?|\$[\d,]+/g;

/** Every number/metric token in the text, in order (may repeat). */
export function extractMetricTokens(text: string): string[] {
  return text.match(METRIC_TOKEN_PATTERN) ?? [];
}

/**
 * Metric tokens of `claim` that are not tokens of any source. Compared as
 * whole tokens, so "8" in a summary is not "found" inside "2018".
 */
export function findUnsupportedMetricTokens(
  claim: string,
  sources: string[],
): string[] {
  const known = new Set(sources.flatMap(extractMetricTokens));
  return extractMetricTokens(claim).filter((token) => !known.has(token));
}

/**
 * Drops sentence-ending periods ("on Kubernetes." -> "on Kubernetes ") so a
 * tool at the end of a sentence is matched as a whole word. Periods inside a
 * token ("Node.js", "3.5") are kept.
 */
export function withoutSentencePeriods(text: string): string {
  return text.replace(/\.(?=\s|$)/g, ' ');
}

/** All text of a parsed resume (every string value, any depth), one per line. */
export function collectResumeText(content: TailoredContent): string {
  const parts: string[] = [];
  const visit = (value: unknown): void => {
    if (typeof value === 'string') {
      parts.push(value);
    } else if (Array.isArray(value)) {
      value.forEach(visit);
    } else if (value && typeof value === 'object') {
      Object.values(value).forEach(visit);
    }
  };
  visit(content);
  return parts.join('\n');
}
