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

/** What the removal transaction did, for the steps after it. */
export interface OnboardingResumeRemoval {
  removedFileUrls: string[];
  auditId: string;
  changes: OnboardingResumeChanges;
}

/** Response of POST /users/processed-resumes/:id/retry. */
export interface ResumeReadingRetryResult {
  extractId: string;
  status: QueueMessageStatus.QUEUED;
}
