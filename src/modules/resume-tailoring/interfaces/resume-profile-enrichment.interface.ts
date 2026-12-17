/**
 * Resume Profile Enrichment Interfaces
 *
 * Defines types for profile-level Q&A and enriched resume profile status
 * used by GET /users/resume-profile-status and profile-questions endpoints.
 */
import type { EnrichedResumeProfile } from '../../../database/entities/enriched-resume-profile.entity';
import type { ProfileQuestionsStatus } from '../enums/profile-questions-status.enum';
import { ResumeReadingProgress } from './resume-reading.interface';

/** What one enrichment run writes onto the enriched profile. */
export type EnrichedProfileFields = Pick<
  EnrichedResumeProfile,
  | 'enrichedContent'
  | 'originalContent'
  | 'profileCompleteness'
  | 'questionsTotal'
  | 'questionsAnswered'
>;

export type TailoringMode = 'none' | 'standard' | 'enhanced' | 'precision';

export type ProcessingStatus =
  | 'none'
  | 'queued'
  | 'processing'
  | 'completed'
  | 'failed';

/** Counts and mode, plus the reading progress of the active resume (O3). */
export interface ResumeProfileStatusResponse extends ResumeReadingProgress {
  hasResume: boolean;
  processingStatus: ProcessingStatus;
  questionsTotal: number;
  /** Answered with text; skipped questions are not answered (O7). */
  questionsAnswered: number;
  questionsSkipped: number;
  /** Outcome of question generation (O7); null while reading or unknown. */
  questionsStatus: ProfileQuestionsStatus | null;
  profileCompleteness: number;
  enrichedProfileId: string | null;
  tailoringMode: TailoringMode;
}

export interface ProfileQuestionStatus {
  id: string;
  workExperienceIndex: number;
  bulletPointIndex: number;
  originalBulletPoint: string;
  questionText: string;
  questionCategory: string;
  userResponse: string | null;
  isAnswered: boolean;
  isSkipped: boolean;
  exampleAnswer: string | null;
  orderIndex: number;
  companyName: string | null;
  jobTitle: string | null;
}

export interface AnswerProfileQuestionPayload {
  questionId: string;
  response: string | null;
}

export const ProcessingStatusEnum = {
  NONE: 'none',
  QUEUED: 'queued',
  PROCESSING: 'processing',
  COMPLETED: 'completed',
  FAILED: 'failed',
} as const satisfies Record<string, ProcessingStatus>;

export const TailoringModeEnum = {
  NONE: 'none',
  STANDARD: 'standard',
  ENHANCED: 'enhanced',
  PRECISION: 'precision',
} as const satisfies Record<string, TailoringMode>;
