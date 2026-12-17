/** What the tailored summary is checked against (TODO 15). */
export interface SummaryGroundingContext {
  /** Every string of the whole source resume (not the ranked subset). */
  sourceResumeText: string;
  /** Tool names to watch for: the user's skills plus the job's technologies. */
  toolVocabulary: Set<string>;
  /** The job's technologies as the job writes them ("Go", "R"). */
  jobToolSpellings: string[];
  /** Years worked from the roles' dates (as the cover-letter check), or null. */
  experienceYears: number | null;
}
