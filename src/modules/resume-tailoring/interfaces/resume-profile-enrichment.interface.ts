/**
 * Resume Profile Enrichment Interfaces
 *
 * Defines types for profile-level Q&A and enriched resume profile status
 * used by GET /users/resume-profile-status and profile-questions endpoints.
 */
import { ResumeReadingProgress } from './resume-reading.interface';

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
  questionsAnswered: number;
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
