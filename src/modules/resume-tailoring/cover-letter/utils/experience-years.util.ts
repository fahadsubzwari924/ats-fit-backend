import {
  CURRENT_ROLE_PATTERN,
  MONTH_NAMES,
  MONTHS_PER_YEAR,
} from '../constants/letter-checks.constants';
import type { ResumeRoleDates } from '../interfaces/cover-letter-checks.interface';

const monthIndexOf = (year: number, month: number): number =>
  year * MONTHS_PER_YEAR + month;

/**
 * A resume date as a month index. Reads "Present", "2021-03(-15)",
 * "Mar 2021" / "March 2021", "03/2021" and "2021" (January for a start,
 * December for an end). Null when unreadable.
 */
export function toMonthIndex(
  raw: string | null | undefined,
  isEnd: boolean,
  now: Date,
): number | null {
  const text = raw?.trim().toLowerCase() ?? '';
  if (!text) return null;
  const current = monthIndexOf(now.getFullYear(), now.getMonth());
  if (CURRENT_ROLE_PATTERN.test(text)) return current;
  const isoMonth = /^(\d{4})-(\d{1,2})/.exec(text);
  if (isoMonth) return monthIndexOf(+isoMonth[1], +isoMonth[2] - 1);
  const named = /([a-z]{3,})\.?\s*,?\s*(\d{4})/.exec(text);
  const namedMonth = named ? MONTH_NAMES.indexOf(named[1].slice(0, 3)) : -1;
  if (named && namedMonth >= 0) return monthIndexOf(+named[2], namedMonth);
  const slashed = /^(\d{1,2})\/(\d{4})/.exec(text);
  if (slashed) return monthIndexOf(+slashed[2], +slashed[1] - 1);
  const yearOnly = /(\d{4})/.exec(text);
  if (!yearOnly) return null;
  const index = monthIndexOf(+yearOnly[1], isEnd ? MONTHS_PER_YEAR - 1 : 0);
  return Math.min(index, current);
}

/**
 * Years worked, from the roles' dates: the months covered by at least one
 * role (overlaps counted once, gaps left out), one decimal. A role without
 * an end date counts until now. Null when no role has a readable start.
 */
export function experienceYears(
  roles: ResumeRoleDates[],
  now: Date,
): number | null {
  const spans = roles
    .map((role) => {
      const start = toMonthIndex(role.startDate, false, now);
      const end =
        toMonthIndex(role.endDate, true, now) ??
        monthIndexOf(now.getFullYear(), now.getMonth());
      return start === null || end < start ? null : [start, end + 1];
    })
    .filter((span): span is number[] => span !== null)
    .sort((a, b) => a[0] - b[0]);
  if (!spans.length) return null;
  let months = 0;
  let [openStart, openEnd] = spans[0];
  for (const [start, end] of spans.slice(1)) {
    if (start <= openEnd) {
      openEnd = Math.max(openEnd, end);
      continue;
    }
    months += openEnd - openStart;
    [openStart, openEnd] = [start, end];
  }
  months += openEnd - openStart;
  return Math.round((months / MONTHS_PER_YEAR) * 10) / 10;
}
