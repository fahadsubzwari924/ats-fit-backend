import { HttpStatus } from '@nestjs/common';
import { Resume } from '../../../database/entities/resume.entity';
import { CustomHttpException } from '../../../shared/exceptions/custom-http-exceptions';
import { ResumeReplacementErrorCode } from '../../../shared/enums/resume-replacement.enum';

const SAME_ONBOARDING_FILE_MESSAGE =
  'This is the same file you already chose. Choose a different file, or use Retry if reading it failed.';

/**
 * R3: choosing the file that is already in place changes nothing, so it is
 * refused (400 SAME_FILE_AS_ACTIVE). Files stored before content hashes
 * existed have none and never match.
 */
export function assertDifferentResumeFile(
  currentFiles: Pick<Resume, 'contentHash'>[],
  contentHash: string,
  message = SAME_ONBOARDING_FILE_MESSAGE,
): void {
  const isSameFile = currentFiles.some(
    (file) => !!file.contentHash && file.contentHash === contentHash,
  );
  if (!isSameFile) return;
  throw new CustomHttpException(
    {
      message,
      errorCode: ResumeReplacementErrorCode.SAME_FILE_AS_ACTIVE,
    },
    HttpStatus.BAD_REQUEST,
  );
}
