import { TailoredContent } from '../interfaces/resume-extracted-keywords.interface';
import {
  readDurations,
  withoutDurations,
} from '../cover-letter/utils/letter-numbers.util';
import { isDurationBacked } from '../cover-letter/utils/letter-checks.builder';
import { ENGLISH_WORD_TOOL_NAMES } from '../constants/summary.constants';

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
 * Numbers in the summary that nothing backs. A length of time ("6+ years")
 * is backed like in the cover-letter check: within the years worked from
 * role dates (+0.5) or stated in a source. Every other number must appear
 * as a token in a source.
 */
export function countUnbackedNumbers(
  summary: string,
  sources: string[],
  experienceYears: number | null,
): number {
  const statedDurations = sources.flatMap(readDurations);
  const unbackedDurations = readDurations(summary).filter(
    (duration) => !isDurationBacked(duration, experienceYears, statedDurations),
  );
  const unsupportedFigures = findUnsupportedMetricTokens(
    withoutDurations(summary),
    sources,
  );
  return unbackedDurations.length + unsupportedFigures.length;
}

/**
 * False for a tool that is also an English word (see
 * ENGLISH_WORD_TOOL_NAMES) unless the summary writes it exactly as the job
 * does, as a standalone word. True for every other tool.
 */
export function isToolMention(
  summary: string,
  tool: string,
  jobToolSpellings: string[],
): boolean {
  if (!ENGLISH_WORD_TOOL_NAMES.has(tool)) return true;
  return jobToolSpellings
    .filter((spelling) => spelling.trim().toLowerCase() === tool)
    .some((spelling) => {
      const escaped = spelling.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      return new RegExp(
        `(^|[\\s,(/])${escaped}(?=$|[\\s,;:)/!?]|\\.(?:\\s|$))`,
      ).test(summary);
    });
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
