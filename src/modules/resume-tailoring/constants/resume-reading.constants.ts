import { JobOptions } from 'bull';
import { ResumeReadingStage } from '../enums/resume-reading.enum';

/** The stages shown as steps, in order (`done` is the end state, not a step). */
export const RESUME_READING_STEPS: ReadonlyArray<ResumeReadingStage> = [
  ResumeReadingStage.READING_FILE,
  ResumeReadingStage.FINDING_ROLES,
  ResumeReadingStage.SPOTTING_LINES,
];

/**
 * Fewer non-space characters than this means the PDF has no text layer
 * (a scan or an image): retrying cannot help, the user needs another file.
 */
export const MIN_READABLE_RESUME_TEXT_CHARS = 50;

/** Text stored on the queue message of a job whose file was replaced. */
export const SUPERSEDED_READING_DETAILS =
  'Superseded: the resume was replaced or removed while it was being read';

/** Longest name copied from a resume into `users.full_name` (varchar 255). */
export const MAX_NAME_FROM_RESUME_LENGTH = 120;

/** Bull options of every resume extraction job (first read and retries). */
export const RESUME_EXTRACTION_JOB_OPTIONS: JobOptions = {
  priority: 1,
  delay: 0,
  attempts: 3,
  backoff: { type: 'exponential', delay: 2000 },
};
