import type {
  LetterFigureUnit,
  LetterNumberKind,
} from '../enums/letter-number-kind.enum';

/** A number in the letter and whether the resume backs it (L3). */
export interface LetterNumberCheck {
  /** As written in the letter: "40%", "$1.2M", "6+ years". */
  text: string;
  kind: LetterNumberKind;
  inResume: boolean;
}

/** GET / PATCH `checks` (L3, design A-03 / A-04). */
export interface CoverLetterChecks {
  numbersFound: LetterNumberCheck[];
  /** `text` of each number the resume doesn't back. */
  numbersNotInResume: string[];
  /** Must-haves the resume has that the letter doesn't name. */
  keywordsNotMentioned: string[];
  /** Years of experience from the resume's role dates; null when unknown. */
  experienceYears: number | null;
}

/** A number read from text, normalised for comparison. */
export interface LetterNumber {
  text: string;
  kind: LetterNumberKind;
  /** Figures: the value with k / M / B applied. Durations: years. */
  value: number;
  unit: LetterFigureUnit;
}

/** What the letter's numbers and words are checked against. */
export interface LetterCheckEvidence {
  /** Tailored resume text plus the original resume text. */
  resumeText: string;
  experienceYears: number | null;
  /** The job's must-haves the tailored resume has. */
  resumeMustHaves: string[];
}

/** A role's dates as the resume states them. */
export interface ResumeRoleDates {
  startDate?: string | null;
  endDate?: string | null;
}
