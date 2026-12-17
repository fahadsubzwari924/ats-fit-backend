import type {
  GenerationChangeKind,
  GenerationChangeSource,
  GenerationChangeStatus,
} from '../enums/generation-change.enum';

/** The question whose answer gave this change its number. */
export interface GenerationChangeSourceDetail {
  questionId: string;
  employer: string;
  /** "Q1": the question's position in the user's list. */
  label: string;
}

/**
 * One change between the original resume and the tailored one (J5).
 * Ids are stable: `summary`, `headline`, `exp{i}-b{j}` (bullet j of role i on
 * the new resume), `exp{i}-title`, `exp{i}-r{k}` (original bullet k removed),
 * `skills-{category}`, `edu-r{k}`, `cert-r{k}`.
 */
export interface GenerationChange {
  id: string;
  kind: GenerationChangeKind;
  /** Display section: "Summary", "Skills", "Experience · Brightline"… */
  section: string;
  /** Role index for experience changes. */
  experienceIndex?: number;
  original: string;
  tailored: string;
  source: GenerationChangeSource;
  sourceDetail?: GenerationChangeSourceDetail;
  /** Job keywords this change brought into the resume. */
  keywordsAdded: string[];
  /** Numbers in the new text that the original line did not have. */
  numbersAdded: number;
  status: GenerationChangeStatus;
  /** The user's wording, when `status` is `edited` (J6). */
  editedText?: string;
  /**
   * True when the user's edit adds a number or a tool that neither the
   * original nor the tailored line has: outside "Nothing invented".
   */
  isEditedByYou?: boolean;
}

/** Totals, computed only from the list of changes. */
export interface GenerationChangeCounts {
  total: number;
  byKind: Record<GenerationChangeKind, number>;
  bySource: Record<GenerationChangeSource, number>;
  /** Distinct keywords across all changes. */
  keywordsAdded: number;
  /** Sum of `numbersAdded`. */
  numbersAdded: number;
  /** Changed lines that gained at least one number. */
  linesWithNewNumbers: number;
  /** Distinct sections with at least one change. */
  sectionsChanged: number;
}
