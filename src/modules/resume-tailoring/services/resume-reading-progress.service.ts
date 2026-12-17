import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { QueueMessage } from '../../../database/entities/queue-message.entity';
import { QueueMessageStatus } from '../../../shared/enums/queue-message.enum';
import {
  ResumeReadingFailureReason,
  ResumeReadingStage,
} from '../enums/resume-reading.enum';
import {
  ResumeReadingMetadata,
  ResumeReadingTimeline,
} from '../interfaces/resume-reading.interface';
import { advanceReadingTimeline } from '../utils/resume-reading-timeline.util';
import { SUPERSEDED_READING_DETAILS } from '../constants/resume-reading.constants';

/**
 * Writes the reading status and named stages of a resume extraction to its
 * queue message, so polling screens show real progress (O3). Metadata keys
 * are merged into the existing JSON, never replacing other keys.
 */
@Injectable()
export class ResumeReadingProgressService {
  private readonly logger = new Logger(ResumeReadingProgressService.name);

  constructor(
    @InjectRepository(QueueMessage)
    private readonly queueMessageRepository: Repository<QueueMessage>,
  ) {}

  /** An attempt begins: PROCESSING, attempts + 1, first stage open. */
  async markAttemptStarted(
    queueMessageId: string,
    at: Date = new Date(),
  ): Promise<ResumeReadingTimeline> {
    const timeline = advanceReadingTimeline(
      {},
      ResumeReadingStage.READING_FILE,
      at,
    );
    await this.write(
      queueMessageId,
      { status: QueueMessageStatus.PROCESSING, startedAt: at },
      this.stageMetadata(ResumeReadingStage.READING_FILE, timeline, at),
      true,
    );
    return timeline;
  }

  async markStage(
    queueMessageId: string,
    timeline: ResumeReadingTimeline,
    stage: ResumeReadingStage,
    at: Date = new Date(),
  ): Promise<ResumeReadingTimeline> {
    const next = advanceReadingTimeline(timeline, stage, at);
    await this.write(queueMessageId, {}, this.stageMetadata(stage, next, at));
    return next;
  }

  async markCompleted(
    queueMessageId: string,
    timeline: ResumeReadingTimeline,
    startedAt: Date,
    result: Record<string, unknown>,
  ): Promise<void> {
    const at = new Date();
    const done = advanceReadingTimeline(timeline, ResumeReadingStage.DONE, at);
    await this.write(
      queueMessageId,
      {
        status: QueueMessageStatus.COMPLETED,
        completedAt: at,
        processingDurationMs: at.getTime() - startedAt.getTime(),
        result,
      },
      this.stageMetadata(ResumeReadingStage.DONE, done, at),
    );
  }

  /** Last attempt failed: FAILED with the reason. The stage stays as it was. */
  async markFinalFailure(
    queueMessageId: string,
    reason: ResumeReadingFailureReason,
    errorDetails: string,
    startedAt: Date,
  ): Promise<void> {
    const at = new Date();
    await this.write(
      queueMessageId,
      {
        status: QueueMessageStatus.FAILED,
        completedAt: at,
        processingDurationMs: at.getTime() - startedAt.getTime(),
        errorDetails,
      },
      { failureReason: reason },
    );
  }

  /** The extract was replaced or removed: end the message without a reason. */
  async markSuperseded(queueMessageId: string): Promise<void> {
    await this.write(
      queueMessageId,
      {
        status: QueueMessageStatus.FAILED,
        completedAt: new Date(),
        errorDetails: SUPERSEDED_READING_DETAILS,
      },
      {},
    );
  }

  /**
   * Back to QUEUED for a manual retry, stages and reason cleared. Only a
   * FAILED message moves, so two retries at once queue one job: returns
   * false when the message was not failed.
   */
  async requeueIfFailed(queueMessageId: string): Promise<boolean> {
    const affected = await this.write(
      queueMessageId,
      {
        status: QueueMessageStatus.QUEUED,
        startedAt: null,
        completedAt: null,
        processingDurationMs: null,
        errorDetails: null,
        result: null,
      },
      {
        stage: null,
        stageStartedAt: null,
        stageTimeline: {},
        failureReason: null,
      },
      false,
      QueueMessageStatus.FAILED,
    );
    return affected > 0;
  }

  private stageMetadata(
    stage: ResumeReadingStage,
    timeline: ResumeReadingTimeline,
    at: Date,
  ): ResumeReadingMetadata {
    return {
      stage,
      stageStartedAt: at.toISOString(),
      stageTimeline: timeline,
      failureReason: null,
    };
  }

  private async write(
    queueMessageId: string,
    columns: Partial<QueueMessage>,
    metadata: ResumeReadingMetadata,
    countsAttempt = false,
    onlyFromStatus?: QueueMessageStatus,
  ): Promise<number> {
    const update = this.queueMessageRepository
      .createQueryBuilder()
      .update(QueueMessage)
      .set({
        ...columns,
        metadata: () =>
          `COALESCE(metadata, '{}'::jsonb) || CAST(:readingMetadata AS jsonb)`,
        ...(countsAttempt && { attempts: () => 'attempts + 1' }),
      })
      .setParameter('readingMetadata', JSON.stringify(metadata))
      .where('id = :id', { id: queueMessageId });
    if (onlyFromStatus) {
      update.andWhere('status = :fromStatus', { fromStatus: onlyFromStatus });
    }
    const outcome = await update.execute();
    this.logger.debug(
      `Queue message ${queueMessageId}: ${columns.status ?? metadata.stage ?? 'metadata'}`,
    );
    return outcome.affected ?? 0;
  }
}
