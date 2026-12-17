import {
  DURATION_PATTERN,
  FIGURE_MULTIPLIERS,
  FIGURE_PATTERN,
  MONTH_UNIT_PREFIX,
  MONTHS_PER_YEAR,
  MULTIPLIER_UNITS,
  PERCENT_UNITS,
} from '../constants/letter-checks.constants';
import {
  LetterFigureUnit,
  LetterNumberKind,
} from '../enums/letter-number-kind.enum';
import type { LetterNumber } from '../interfaces/cover-letter-checks.interface';

function figureUnit(unitWord: string): LetterFigureUnit {
  if (PERCENT_UNITS.includes(unitWord)) return LetterFigureUnit.PERCENT;
  if (MULTIPLIER_UNITS.includes(unitWord)) return LetterFigureUnit.MULTIPLIER;
  return LetterFigureUnit.PLAIN;
}

/** Lengths of time: "5 years", "6+ years", "18 months" (value in years). */
export function readDurations(text: string): LetterNumber[] {
  return [...text.matchAll(DURATION_PATTERN)].map((match) => {
    const amount = parseFloat(match[1]);
    const isMonths = match[3].toLowerCase().startsWith(MONTH_UNIT_PREFIX);
    return {
      text: match[0].trim(),
      kind: LetterNumberKind.DURATION,
      value: isMonths ? amount / MONTHS_PER_YEAR : amount,
      unit: LetterFigureUnit.PLAIN,
    };
  });
}

/** The text with every duration blanked, so its number isn't read twice. */
export function withoutDurations(text: string): string {
  return text.replace(DURATION_PATTERN, (match) => ' '.repeat(match.length));
}

/** Figures: "40%", "$1.2M", "3x", "1,200", "2019" (k / M / B applied). */
export function readFigures(text: string): LetterNumber[] {
  return [...text.matchAll(FIGURE_PATTERN)].map((match) => {
    const unitWord = (match[4] ?? '').toLowerCase();
    const base = parseFloat(`${match[2].replace(/,/g, '')}${match[3] ?? ''}`);
    return {
      text: match[0].trim(),
      kind: LetterNumberKind.FIGURE,
      value: base * (FIGURE_MULTIPLIERS[unitWord] ?? 1),
      unit: figureUnit(unitWord),
    };
  });
}

/** Durations first, then the figures left once they are blanked. */
export function readLetterNumbers(text: string): LetterNumber[] {
  return [...readDurations(text), ...readFigures(withoutDurations(text))];
}

const sameValue = (a: number, b: number): boolean =>
  Math.abs(a - b) <= Math.max(Math.abs(a), Math.abs(b)) * 1e-9;

/**
 * A figure the resume states too. A plain number matches the same value
 * in any form ("40" ~ "40%"); a percentage or multiplier needs the same kind.
 */
export function isFigureBacked(
  figure: LetterNumber,
  resumeFigures: LetterNumber[],
): boolean {
  return resumeFigures.some(
    (candidate) =>
      sameValue(candidate.value, figure.value) &&
      (figure.unit === LetterFigureUnit.PLAIN ||
        candidate.unit === figure.unit),
  );
}
