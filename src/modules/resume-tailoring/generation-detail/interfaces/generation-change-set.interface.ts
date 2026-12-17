import type { KeywordCoverageAnalysis } from '../../interfaces/enhanced-resume-diff.interface';
import type { EnhancedResumeDiff } from '../../interfaces/enhanced-resume-diff.interface';
import type {
  GenerationChange,
  GenerationChangeCounts,
} from './generation-change.interface';

/**
 * Everything derived from one comparison of original → tailored. The detail
 * endpoint, the diff endpoint and the /generate X-* headers all read it, so
 * their numbers agree (KB 2).
 */
export interface GenerationChangeSet {
  /** Null when there is no original to compare with. */
  diff: EnhancedResumeDiff | null;
  changes: GenerationChange[];
  counts: GenerationChangeCounts;
  unchangedBullets: number;
  keywordAnalysis: KeywordCoverageAnalysis | null;
}

/** Inputs of the change-list builder. */
export interface GenerationChangeContext {
  diff: EnhancedResumeDiff;
  /** Answered profile questions by "role:bullet" of the original resume. */
  answeredQuestions: Map<string, AnsweredQuestion>;
}

/** A profile question with a non-empty answer. */
export interface AnsweredQuestion {
  id: string;
  orderIndex: number;
  answer: string;
}

/** GET /resume-tailoring/diff/:id: the diff with the change-list counts. */
export interface GenerationDiffWithCounts extends EnhancedResumeDiff {
  counts: GenerationChangeCounts;
}
