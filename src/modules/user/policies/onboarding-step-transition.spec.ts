import { OnboardingStep } from '../../../shared/enums/onboarding-step.enum';
import {
  isCompletedOnboardingStep,
  resolveOnboardingStepChange,
} from './onboarding-step-transition';

const { UPLOAD, READING, REVIEW, NUMBERS, READY, DONE } = OnboardingStep;

describe('resolveOnboardingStepChange', () => {
  it.each([
    [UPLOAD, READING],
    [READING, REVIEW],
    [NUMBERS, READY],
    [READY, DONE],
    [UPLOAD, DONE],
  ])('moves forward %s -> %s', (current, requested) => {
    expect(resolveOnboardingStepChange(current, requested)?.step).toBe(
      requested,
    );
  });

  it('completes onboarding at "Looks right" (review -> numbers)', () => {
    expect(resolveOnboardingStepChange(REVIEW, NUMBERS)).toEqual({
      step: NUMBERS,
      completesOnboarding: true,
    });
  });

  it('does not complete onboarding inside Setup', () => {
    expect(resolveOnboardingStepChange(UPLOAD, REVIEW)).toEqual({
      step: REVIEW,
      completesOnboarding: false,
    });
  });

  it.each([
    [REVIEW, UPLOAD],
    [REVIEW, READING],
    [READING, UPLOAD],
  ])(
    'lets Setup go back %s -> %s (different file, try again)',
    (current, requested) => {
      expect(resolveOnboardingStepChange(current, requested)).toEqual({
        step: requested,
        completesOnboarding: false,
      });
    },
  );

  it.each([
    [NUMBERS, REVIEW],
    [NUMBERS, UPLOAD],
    [READY, NUMBERS],
    [DONE, READY],
    [DONE, UPLOAD],
  ])('never moves back from %s to %s', (current, requested) => {
    expect(resolveOnboardingStepChange(current, requested)).toBeNull();
  });

  it('treats the same step as no change', () => {
    expect(resolveOnboardingStepChange(REVIEW, REVIEW)).toBeNull();
    expect(resolveOnboardingStepChange(DONE, DONE)).toBeNull();
  });
});

describe('isCompletedOnboardingStep', () => {
  it('is true from numbers on', () => {
    expect([UPLOAD, READING, REVIEW].map(isCompletedOnboardingStep)).toEqual([
      false,
      false,
      false,
    ]);
    expect([NUMBERS, READY, DONE].map(isCompletedOnboardingStep)).toEqual([
      true,
      true,
      true,
    ]);
  });
});
