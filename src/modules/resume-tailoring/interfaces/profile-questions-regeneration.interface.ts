import type { ProfileQuestionResponseDto } from '../dtos/profile-question-response.dto';
import type { ProfileQuestionsStatus } from '../enums/profile-questions-status.enum';

/** Regenerations left today (3 per user per UTC day). */
export interface ProfileQuestionsRegenerateAllowance {
  limit: number;
  remaining: number;
  /** ISO time the count starts again (next UTC midnight). */
  resetsAt: string;
}

/** One counted regeneration; released when it never ran. */
export interface ProfileQuestionsRegenerateClaim {
  auditId: string;
  regenerations: ProfileQuestionsRegenerateAllowance;
}

/** Response of POST resume-tailoring/profile-questions/regenerate (O7). */
export interface ProfileQuestionsRegenerateResult {
  questionsStatus: ProfileQuestionsStatus;
  questionsTotal: number;
  questions: ProfileQuestionResponseDto[];
  regenerations: ProfileQuestionsRegenerateAllowance;
}

/** Details of a 409 PROFILE_QUESTIONS_NOT_FAILED. */
export interface ProfileQuestionsStatusDetails {
  questionsStatus: ProfileQuestionsStatus | null;
}
