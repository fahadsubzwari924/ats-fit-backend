import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { BatchTailoringRun } from '../../../database/entities/batch-tailoring-run.entity';
import { BatchTailoringV2EventsGateway } from './batch-tailoring-v2.events.gateway';
import { TailoringRunEventsGateway } from './tailoring-run-events.gateway';
import type { TailoringRunEventName } from './constants/tailoring-runs.constants';
import { returningRows } from './utils/returning-rows.util';
import { toRunErrorLog } from './utils/run-error-log.util';

/**
 * Publishes run events to both streams: the batch v2 per-batch stream
 * (legacy shapes, numbered by the run's `last_event_id`) and the per-user
 * runs stream (J4 shapes). Delivery is advisory — snapshots are the source
 * of truth — so publishing never throws.
 */
@Injectable()
export class RunEventsPublisher {
  private readonly logger = new Logger(RunEventsPublisher.name);

  constructor(
    @InjectRepository(BatchTailoringRun)
    private readonly runRepo: Repository<BatchTailoringRun>,
    private readonly batchEvents: BatchTailoringV2EventsGateway,
    private readonly runEvents: TailoringRunEventsGateway,
  ) {}

  /** Batch v2 stream: next event id from the run row, then publish. */
  async emitBatchEvent(
    batchId: string,
    eventName: string,
    data: Record<string, unknown>,
  ): Promise<void> {
    try {
      const rows = returningRows<{ last_event_id: number }>(
        await this.runRepo.query(
          `UPDATE batch_tailoring_runs SET last_event_id = last_event_id + 1 WHERE id = $1 RETURNING last_event_id`,
          [batchId],
        ),
      );
      const eventId = rows[0]?.last_event_id ?? 0;
      this.batchEvents.publish({ batchId, eventName, data, eventId });
    } catch (emitError) {
      this.logFailure('batch_v2.sse_publish_failed', emitError, {
        batchId,
        sseEvent: eventName,
      });
    }
  }

  /** Per-user runs stream (`GET /resume-tailoring/runs/events`). */
  publishRunEvent(
    userId: string,
    eventName: TailoringRunEventName,
    data: Record<string, unknown>,
  ): void {
    try {
      this.runEvents.publish({ userId, eventName, data });
    } catch (publishError) {
      this.logFailure('tailoring_run.sse_publish_failed', publishError, {
        userId,
        sseEvent: eventName,
      });
    }
  }

  private logFailure(
    event: string,
    error: unknown,
    context: Record<string, unknown>,
  ): void {
    this.logger.error(
      toRunErrorLog(event, error, context),
      error instanceof Error ? error.stack : undefined,
    );
  }
}
