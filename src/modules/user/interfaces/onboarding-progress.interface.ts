import type { OnboardingStep } from '../../../shared/enums/onboarding-step.enum';

/** An allowed move of `users.onboarding_step`. */
export interface OnboardingStepChange {
  step: OnboardingStep;
  /** True when the move confirms the resume ("Looks right") or goes past it. */
  completesOnboarding: boolean;
}
