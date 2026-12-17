import { ResumeReadingFailureReason } from '../enums/resume-reading.enum';

/** A reading failure that knows its user-facing reason. */
export class ResumeReadingError extends Error {
  constructor(
    readonly reason: ResumeReadingFailureReason,
    message: string,
    readonly isRetryable = true,
  ) {
    super(message);
    this.name = 'ResumeReadingError';
  }
}
