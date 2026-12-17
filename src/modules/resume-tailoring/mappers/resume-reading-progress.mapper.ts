import { QueueMessage } from '../../../database/entities/queue-message.entity';
import { QueueMessageStatus } from '../../../shared/enums/queue-message.enum';
import { RESUME_READING_STEPS } from '../constants/resume-reading.constants';
import {
  ResumeReadingStage,
  ResumeReadingStageStatus,
} from '../enums/resume-reading.enum';
import {
  ResumeReadingMetadata,
  ResumeReadingProgress,
  ResumeReadingStepTimes,
  ResumeReadingStepView,
} from '../interfaces/resume-reading.interface';

export const NO_READING_PROGRESS: ResumeReadingProgress = {
  extractId: null,
  processingStage: null,
  stages: [],
  startedAt: null,
  completedAt: null,
  totalDurationMs: null,
  failureReason: null,
  isFinalFailure: false,
};

const durationOf = (times?: ResumeReadingStepTimes): number | null =>
  times?.completedAt
    ? Date.parse(times.completedAt) - Date.parse(times.startedAt)
    : null;

function stepStatus(
  times: ResumeReadingStepTimes | undefined,
  isCurrent: boolean,
  hasFailed: boolean,
): ResumeReadingStageStatus {
  if (isCurrent && hasFailed) return ResumeReadingStageStatus.FAILED;
  if (times?.completedAt) return ResumeReadingStageStatus.DONE;
  if (isCurrent) return ResumeReadingStageStatus.ACTIVE;
  return ResumeReadingStageStatus.PENDING;
}

/** Reading progress of one extract from its queue message (read-only). */
export function toResumeReadingProgress(
  extractId: string,
  queueMessage: QueueMessage | null | undefined,
): ResumeReadingProgress {
  const metadata = (queueMessage?.metadata ?? {}) as ResumeReadingMetadata;
  const timeline = metadata.stageTimeline ?? {};
  const stage = metadata.stage ?? null;
  const hasFailed = queueMessage?.status === QueueMessageStatus.FAILED;
  const isDone = stage === ResumeReadingStage.DONE;

  const stages: ResumeReadingStepView[] = RESUME_READING_STEPS.map((name) => ({
    name,
    status: stepStatus(timeline[name], name === stage, hasFailed),
    durationMs: durationOf(timeline[name]),
  }));

  const startedAt = queueMessage?.startedAt ?? null;
  const completedAt = isDone ? (queueMessage?.completedAt ?? null) : null;
  return {
    extractId,
    processingStage: stage,
    stages,
    startedAt,
    completedAt,
    totalDurationMs:
      isDone && queueMessage?.processingDurationMs != null
        ? queueMessage.processingDurationMs
        : null,
    failureReason: hasFailed ? (metadata.failureReason ?? null) : null,
    isFinalFailure: hasFailed,
  };
}
