import { ExtractedResumeContent } from '../../../database/entities/extracted-resume-content.entity';
import { TailoringQuestion } from '../../../database/entities/tailoring-session.entity';
import type { ProfileQuestionResponseDto } from '../dtos/profile-question-response.dto';
import type { ProfileQuestionsStatus } from '../enums/profile-questions-status.enum';

/** Profile questions that belong to the user's active (non-archived) resume. */
export interface ActiveProfileQuestions {
  activeExtract: ExtractedResumeContent | null;
  questions: TailoringQuestion[];
}

/** How far the user got through the profile questions of one resume. */
export interface ProfileQuestionCompletion {
  questionsTotal: number;
  /** Answered with text. A skip is not an answer (O7). */
  questionsAnswered: number;
  /** Skipped: still on the to-do list. */
  questionsSkipped: number;
  profileCompleteness: number;
}

/** Response of POST resume-tailoring/profile-questions/answer. */
export interface ProfileQuestionAnswerResult {
  saved: boolean;
  profileCompleteness: number;
  enrichedProfileId: string | null;
}

/** Response of POST resume-tailoring/profile-questions/answers (O6). */
export interface ProfileAnswersSaveResult extends ProfileQuestionCompletion {
  /** Answers written in this call. */
  saved: number;
  questionsStatus: ProfileQuestionsStatus | null;
  /** A rewrite of the answered lines is queued (or already pending). */
  enrichmentRequested: boolean;
  /** Every question of the active resume, after the save. */
  questions: ProfileQuestionResponseDto[];
}

/** State right after answers were saved, and whether a rewrite was queued. */
export interface SavedAnswersState {
  completion: ProfileQuestionCompletion;
  questions: TailoringQuestion[];
  enrichmentRequested: boolean;
}
