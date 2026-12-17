import type { QueueMessage } from '../../../../database/entities/queue-message.entity';
import { QueueMessageStatus } from '../../../../shared/enums/queue-message.enum';
import { RESUME_READING_STEPS } from '../../constants/resume-reading.constants';
import { ResumeReadingStage } from '../../enums/resume-reading.enum';
import type { ResumeReadingMetadata } from '../../interfaces/resume-reading.interface';
import { toResumeReadingProgress } from '../../mappers/resume-reading-progress.mapper';
import type {
  ResumeReadTrayItem,
  ResumeReadTrayStatus,
} from '../interfaces/tailoring-run-tray.interface';

const TRAY_STATUS: Readonly<Record<QueueMessageStatus, ResumeReadTrayStatus>> =
  {
    [QueueMessageStatus.QUEUED]: 'queued',
    [QueueMessageStatus.PROCESSING]: 'processing',
    [QueueMessageStatus.RETRYING]: 'processing',
    [QueueMessageStatus.COMPLETED]: 'completed',
    [QueueMessageStatus.FAILED]: 'failed',
  };

function readingStep(stage: ResumeReadingStage | null): number {
  if (!stage) return 0;
  if (stage === ResumeReadingStage.DONE) return RESUME_READING_STEPS.length;
  return RESUME_READING_STEPS.indexOf(stage) + 1;
}

const toIso = (date: Date | null | undefined): string | null =>
  date ? new Date(date).toISOString() : null;

/** A resume read's queue message as a jobs-tray item. */
export function toResumeReadTrayItem(
  message: QueueMessage,
): ResumeReadTrayItem {
  const metadata = (message.metadata ?? {}) as ResumeReadingMetadata & {
    originalFileName?: string;
  };
  const progress = toResumeReadingProgress(message.entityId ?? '', message);
  return {
    kind: 'resume_read',
    id: message.id,
    extractId: message.entityId,
    fileName: metadata.originalFileName ?? null,
    status: TRAY_STATUS[message.status],
    stage: progress.processingStage,
    step: readingStep(progress.processingStage),
    steps: RESUME_READING_STEPS.length,
    stageStartedAt: metadata.stageStartedAt ?? null,
    createdAt: toIso(message.createdAt) ?? '',
    startedAt: toIso(message.startedAt),
    completedAt: toIso(message.completedAt),
    durationMs: message.processingDurationMs ?? null,
    failureReason: progress.failureReason,
  };
}
