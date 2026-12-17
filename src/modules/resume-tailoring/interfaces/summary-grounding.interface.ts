/** What the tailored summary is checked against (TODO 15). */
export interface SummaryGroundingContext {
  /** Every string of the whole source resume (not the ranked subset). */
  sourceResumeText: string;
  /** Tool names to watch for: the user's skills plus the job's technologies. */
  toolVocabulary: Set<string>;
}
