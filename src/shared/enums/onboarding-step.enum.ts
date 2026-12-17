/**
 * Where a user is in onboarding, in order. Stored on `users.onboarding_step`
 * so a user who leaves halfway comes back to the same screen.
 *
 * - `upload`: Setup, choose a resume file.
 * - `reading`: Setup, the resume is being read.
 * - `review`: Setup, "Check what we found".
 * - `numbers`: "Your numbers" (reached by confirming "Looks right"; from here
 *   onboarding counts as complete).
 * - `ready`: Ready screen.
 * - `done`: onboarding finished; the app opens normally.
 */
export enum OnboardingStep {
  UPLOAD = 'upload',
  READING = 'reading',
  REVIEW = 'review',
  NUMBERS = 'numbers',
  READY = 'ready',
  DONE = 'done',
}
