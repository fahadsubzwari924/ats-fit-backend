import type { UserContext } from '../../resume-tailoring/interfaces/user-context.interface';

export interface CreateJobInput {
  userContext: UserContext;
  jobDescription: string;
  /** Absent when the user left it empty; filled from the fit check. */
  jobPosition?: string;
  /** Absent when the user left it empty; filled from the fit check. */
  companyName?: string;
  jobUrl?: string;
}
