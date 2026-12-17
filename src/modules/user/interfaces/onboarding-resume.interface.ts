import { Resume } from '../../../database/entities/resume.entity';
import { ExtractedResumeContent } from '../../../database/entities/extracted-resume-content.entity';
import { QueueMessageStatus } from '../../../shared/enums/queue-message.enum';
import { UploadedResumeResult } from './resume-upload.interface';

export interface OnboardingResumeRequest {
  userId: string;
  file: Express.Multer.File;
  idempotencyKey?: string;
}

/** "Use a different file" changes during onboarding (first upload is free). */
export interface OnboardingResumeChanges {
  used: number;
  limit: number;
  remaining: number;
}

/** Response of POST /users/onboarding/resume. */
export interface OnboardingResumeResult extends UploadedResumeResult {
  onboardingChanges: OnboardingResumeChanges;
}

/** The user's current (active) resume, with the changes already used. */
export interface OnboardingCurrentResume {
  files: Resume[];
  extracts: Pick<ExtractedResumeContent, 'id'>[];
  isChange: boolean;
  used: number;
}

/** The stored new file, before its rows exist. */
export interface OnboardingNewFile {
  s3Url: string;
  fileName: string;
  fileSize: number;
  mimeType: string;
  /** SHA-256 of the bytes (R3). */
  contentHash: string;
  /** Pages of the PDF (R4); null when unknown. */
  pageCount: number | null;
}

/**
 * What the swap transaction did: the new file row is active, the previous
 * file and extract are set aside (inactive) until the new read is queued.
 */
export interface OnboardingResumeSwap {
  newResumeId: string;
  previousFileIds: string[];
  previousFileUrls: string[];
  previousExtractIds: string[];
  auditId: string;
  changes: OnboardingResumeChanges;
}

/** Retries of a failed read left today (UTC); `resetsAt` is ISO 8601. */
export interface ResumeReadingRetryAllowance {
  limit: number;
  remaining: number;
  resetsAt: string;
}

/** A counted retry, so a retry that never ran can be uncounted. */
export interface ResumeReadingRetryClaim {
  auditId: string;
  retries: ResumeReadingRetryAllowance;
}

/** Response of POST /users/processed-resumes/:id/retry. */
export interface ResumeReadingRetryResult {
  extractId: string;
  status: QueueMessageStatus.QUEUED;
  retries: ResumeReadingRetryAllowance;
}
