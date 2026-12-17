import type { CoverLetterContent } from '../../interfaces/cover-letter.interface';
import { DURATION_TOLERANCE_YEARS } from '../constants/letter-checks.constants';
import { LetterNumberKind } from '../enums/letter-number-kind.enum';
import type {
  CoverLetterChecks,
  LetterCheckEvidence,
  LetterNumber,
  LetterNumberCheck,
} from '../interfaces/cover-letter-checks.interface';
import { letterProse } from './cover-letter-paragraphs.util';
import { mentionsKeyword } from './keyword-mention.util';
import {
  isFigureBacked,
  readDurations,
  readFigures,
  readLetterNumbers,
} from './letter-numbers.util';

/**
 * A length of experience is backed when it's within the years worked (from
 * role dates), or the resume states the same length itself.
 */
function isDurationBacked(
  duration: LetterNumber,
  evidence: LetterCheckEvidence,
  resumeDurations: LetterNumber[],
): boolean {
  const years = evidence.experienceYears;
  if (years !== null && duration.value <= years + DURATION_TOLERANCE_YEARS) {
    return true;
  }
  return resumeDurations.some(
    (stated) => Math.abs(stated.value - duration.value) < 1e-9,
  );
}

function uniqueByText(numbers: LetterNumber[]): LetterNumber[] {
  const seen = new Set<string>();
  return numbers.filter((number) => {
    const key = number.text.toLowerCase();
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

function uniqueKeywords(keywords: string[]): string[] {
  const seen = new Set<string>();
  return keywords.filter((keyword) => {
    const key = keyword.trim().toLowerCase();
    if (!key || seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

/**
 * L3: every number in the letter's opening, body and closing, checked
 * against the tailored + original resume text; durations against the years
 * worked; and the job's must-haves the resume has but the letter doesn't
 * name (never skills the resume lacks).
 */
export function buildLetterChecks(
  letter: CoverLetterContent,
  evidence: LetterCheckEvidence,
): CoverLetterChecks {
  const prose = letterProse(letter);
  const resumeFigures = readFigures(evidence.resumeText);
  const resumeDurations = readDurations(evidence.resumeText);
  const numbersFound: LetterNumberCheck[] = uniqueByText(
    readLetterNumbers(prose),
  ).map((number) => ({
    text: number.text,
    kind: number.kind,
    inResume:
      number.kind === LetterNumberKind.DURATION
        ? isDurationBacked(number, evidence, resumeDurations)
        : isFigureBacked(number, resumeFigures),
  }));
  return {
    numbersFound,
    numbersNotInResume: numbersFound
      .filter((number) => !number.inResume)
      .map((number) => number.text),
    keywordsNotMentioned: uniqueKeywords(evidence.resumeMustHaves).filter(
      (keyword) => !mentionsKeyword(prose, keyword),
    ),
    experienceYears: evidence.experienceYears,
  };
}
