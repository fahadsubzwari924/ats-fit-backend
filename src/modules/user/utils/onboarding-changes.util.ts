import { RESUME_REPLACEMENT } from '../../../shared/constants/resume-replacement.constants';
import { OnboardingResumeChanges } from '../interfaces/onboarding-resume.interface';

/** "Use a different file" changes used, out of the onboarding limit. */
export const onboardingChangesOf = (used: number): OnboardingResumeChanges => {
  const limit = RESUME_REPLACEMENT.ONBOARDING_CHANGE_LIMIT;
  return { used, limit, remaining: Math.max(limit - used, 0) };
};
