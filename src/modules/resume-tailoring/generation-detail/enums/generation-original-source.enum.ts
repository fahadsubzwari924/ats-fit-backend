/** What the changes were compared against. */
export enum GenerationOriginalSource {
  /** The user's uploaded resume as read (best: answers can be matched). */
  RESUME_FILE = 'resume_file',
  /**
   * The content the tailoring saw (may already hold enriched lines); used
   * when the uploaded resume it came from is gone.
   */
  TAILORING_INPUT = 'tailoring_input',
  /** Nothing to compare with: no list of changes. */
  NONE = 'none',
}

/** Parts of the detail an older generation can't provide. */
export enum GenerationDetailMissing {
  /** No original to compare with, so no changes. */
  CHANGES = 'changes',
  /** The uploaded resume is gone: every change is marked `reworded`. */
  ANSWER_SOURCES = 'answer_sources',
  /** No saved job analysis: empty keyword coverage. */
  KEYWORD_COVERAGE = 'keyword_coverage',
  /** No saved fit, so no locked keywords. */
  LOCKED_KEYWORDS = 'locked_keywords',
  MATCH_SCORE = 'match_score',
  FIT = 'fit',
  /** Known only after a re-render (J9). */
  PAGE_COUNT = 'page_count',
}
