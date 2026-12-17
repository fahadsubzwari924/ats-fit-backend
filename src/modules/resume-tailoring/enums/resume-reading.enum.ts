/**
 * Named steps of reading an uploaded resume, in order. `done` is written once
 * the questions are saved. Mapping to the real work:
 * - reading_file: download the file from storage and pull its text out
 * - finding_roles: structured extraction (roles, dates, bullets) by the AI
 * - spotting_lines: choosing bullets and generating the profile questions
 */
export enum ResumeReadingStage {
  READING_FILE = 'reading_file',
  FINDING_ROLES = 'finding_roles',
  SPOTTING_LINES = 'spotting_lines',
  DONE = 'done',
}

/** Why a read failed for good (stored on the last attempt only). */
export enum ResumeReadingFailureReason {
  /** The PDF has no readable text (scanned or image-only). */
  NO_TEXT = 'no_text',
  /** The text or the AI extraction could not be read into a resume. */
  EXTRACTION_FAILED = 'extraction_failed',
  /** The file could not be read from storage. */
  STORAGE_ERROR = 'storage_error',
}

export enum ResumeReadingStageStatus {
  PENDING = 'pending',
  ACTIVE = 'active',
  DONE = 'done',
  FAILED = 'failed',
}
