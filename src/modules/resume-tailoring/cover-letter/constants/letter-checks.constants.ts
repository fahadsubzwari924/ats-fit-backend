/**
 * A stated length of experience is backed by the resume when it is at most
 * the years worked (from role dates) plus this, so "6+ years" passes with
 * 5 years 7 months.
 */
export const DURATION_TOLERANCE_YEARS = 0.5;

export const MONTHS_PER_YEAR = 12;

/** "5 years", "6+ years", "3-year", "18 months", "4 yrs". */
export const DURATION_PATTERN =
  /(?<![\w.,])(\d+(?:\.\d+)?)(\+)?\s*-?\s*(years?|yrs?|months?|mos?)\b/gi;

/**
 * "40%", "$1.2M", "3x", "1,200", "12", "2.5 million". Group 1 currency,
 * 2 integer part, 3 decimals, 4 unit word or sign.
 */
export const FIGURE_PATTERN =
  /(?<![\w.,])([$€£])?(\d{1,3}(?:,\d{3})+|\d+)(\.\d+)?(?:\s?(%|percent\b|x\b|k\b|mm\b|m\b|bn\b|b\b|million\b|billion\b|thousand\b))?\+?/gi;

/** Multipliers of the unit words FIGURE_PATTERN reads. */
export const FIGURE_MULTIPLIERS: Readonly<Record<string, number>> = {
  k: 1e3,
  thousand: 1e3,
  m: 1e6,
  mm: 1e6,
  million: 1e6,
  b: 1e9,
  bn: 1e9,
  billion: 1e9,
};

export const PERCENT_UNITS: readonly string[] = ['%', 'percent'];
export const MULTIPLIER_UNITS: readonly string[] = ['x'];
export const MONTH_UNIT_PREFIX = 'mo';

/** End dates that mean "still in this role". */
export const CURRENT_ROLE_PATTERN = /^(present|current|now|today|ongoing)/i;

export const MONTH_NAMES: readonly string[] = [
  'jan',
  'feb',
  'mar',
  'apr',
  'may',
  'jun',
  'jul',
  'aug',
  'sep',
  'oct',
  'nov',
  'dec',
];

/** Splits "Kubernetes (K8s)" or "CI/CD" into names to look for. */
export const KEYWORD_ALTERNATIVE_SEPARATOR = /[()/,]/;
