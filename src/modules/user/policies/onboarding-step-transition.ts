import { OnboardingStep } from '../../../shared/enums/onboarding-step.enum';
import type { OnboardingStepChange } from '../interfaces/onboarding-progress.interface';

/** Onboarding screens in the order the user meets them. */
export const ONBOARDING_STEP_ORDER: readonly OnboardingStep[] = [
  OnboardingStep.UPLOAD,
  OnboardingStep.READING,
  OnboardingStep.REVIEW,
  OnboardingStep.NUMBERS,
  OnboardingStep.READY,
  OnboardingStep.DONE,
];

/**
 * The first step after "Looks right": reaching it (or any later step) marks
 * onboarding as completed.
 */
export const FIRST_COMPLETED_ONBOARDING_STEP = OnboardingStep.NUMBERS;

const positionOf = (step: OnboardingStep): number =>
  ONBOARDING_STEP_ORDER.indexOf(step);

export const isCompletedOnboardingStep = (step: OnboardingStep): boolean =>
  positionOf(step) >= positionOf(FIRST_COMPLETED_ONBOARDING_STEP);

/**
 * Decide whether the user may move from `current` to `requested`.
 *
 * - Before "Looks right" (upload, reading, review) the user may also go back
 *   inside Setup: "Use a different file" and "Try again" return to upload or
 *   reading.
 * - From "Looks right" on (numbers, ready, done) it only moves forward; a
 *   completed onboarding never goes back to Setup, and `done` is final.
 *
 * Returns `null` when nothing changes (same step or a refused move).
 */
export function resolveOnboardingStepChange(
  current: OnboardingStep,
  requested: OnboardingStep,
): OnboardingStepChange | null {
  if (current === requested) return null;

  const isCurrentCompleted = isCompletedOnboardingStep(current);
  const isMovingForward = positionOf(requested) > positionOf(current);
  if (isCurrentCompleted && !isMovingForward) return null;

  return {
    step: requested,
    completesOnboarding: isCompletedOnboardingStep(requested),
  };
}
