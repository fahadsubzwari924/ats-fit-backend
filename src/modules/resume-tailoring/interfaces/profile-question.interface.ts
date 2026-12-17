import type { ProfileQuestionsStatus } from '../enums/profile-questions-status.enum';

export type QuestionCategory =
  | 'metrics'
  | 'impact'
  | 'scope'
  | 'technology'
  | 'outcome';

/** Only the creative output from the LLM — indices are intentionally excluded. */
export interface AIQuestionFromLLM {
  questionText: string;
  questionCategory: QuestionCategory;
  /** Short sample answer for the input placeholder (O7). */
  exampleAnswer?: string;
}

/** Final question with authoritative indices from BulletContext + LLM-generated text. */
export interface ResolvedProfileQuestion {
  workExperienceIndex: number;
  bulletPointIndex: number;
  originalBulletPoint: string;
  questionText: string;
  questionCategory: QuestionCategory;
  exampleAnswer: string | null;
}

/** What question generation did for one read (O7). */
export interface ProfileQuestionGenerationOutcome {
  status: ProfileQuestionsStatus;
  questionsTotal: number;
  /** The extract was replaced or removed meanwhile: nothing was written. */
  isSuperseded: boolean;
}
