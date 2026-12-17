import type { UserContext } from '../../resume-tailoring/interfaces/user-context.interface';

export interface CreateJobInput {
  userContext: UserContext;
  jobDescription: string;
  jobPosition: string;
  companyName: string;
  jobUrl?: string;
}
