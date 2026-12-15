import { ExtractedResumeContent } from '../../../database/entities/extracted-resume-content.entity';
import { TailoringQuestion } from '../../../database/entities/tailoring-session.entity';

/** Profile questions that belong to the user's active (non-archived) resume. */
export interface ActiveProfileQuestions {
  activeExtract: ExtractedResumeContent | null;
  questions: TailoringQuestion[];
}

/** How far the user got through the profile questions of one resume. */
export interface ProfileQuestionCompletion {
  questionsTotal: number;
  questionsAnswered: number;
  profileCompleteness: number;
}

/** Response of POST resume-tailoring/profile-questions/answer. */
export interface ProfileQuestionAnswerResult {
  saved: boolean;
  profileCompleteness: number;
  enrichedProfileId: string | null;
}
