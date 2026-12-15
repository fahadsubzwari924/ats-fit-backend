import type { TailoredContent } from '../../resume-tailoring/interfaces/resume-extracted-keywords.interface';
import type { UserContext } from '../../resume-tailoring/interfaces/user-context.interface';

/**
 * `extractId` is the `extracted_resume_contents` row the profile was built
 * from. It scopes the fit cache so a replaced resume never reuses old scores.
 */
export type JobRelevanceProfileSource =
  | {
      kind: 'enriched';
      profileVersion: number;
      content: TailoredContent;
      extractId?: string;
    }
  | { kind: 'extracted'; content: TailoredContent; extractId?: string }
  | { kind: 'raw-text'; text: string; extractId?: string }
  | { kind: 'none' };

export interface JobRelevanceInput {
  /**
   * Full caller context (id + plan + user type). The plan picks the fit-check
   * limit, so a bare user id is not enough. `null` for guests.
   */
  userContext: UserContext | null;
  profile: JobRelevanceProfileSource;
  jobPosition: string;
  companyName: string;
  jobDescription: string;
  abortSignal?: AbortSignal;
}
