import { ExtractedResumeContent } from '../../../database/entities/extracted-resume-content.entity';
import { QueueMessage } from '../../../database/entities/queue-message.entity';

/** Queue payload keys that point at the stored (private) file. */
const STORAGE_LOCATION_KEYS = new Set(['s3Url']);

/**
 * A processed resume as clients see it (`GET /users/processed-resumes`):
 * the queue payload keeps everything but where the file is stored.
 * Returns copies; the loaded entities are left untouched.
 */
export function toProcessedResumeResponse(
  extract: ExtractedResumeContent,
): ExtractedResumeContent {
  const queueMessage = extract.queueMessage;
  if (!queueMessage?.payload) return extract;

  const payload = Object.fromEntries(
    Object.entries(queueMessage.payload).filter(
      ([key]) => !STORAGE_LOCATION_KEYS.has(key),
    ),
  );
  return Object.assign(new ExtractedResumeContent(), extract, {
    queueMessage: Object.assign(new QueueMessage(), queueMessage, { payload }),
  });
}
