import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import {
  BatchTailoringRun,
  BatchRunCredit,
} from '../../../database/entities/batch-tailoring-run.entity';
import { FeatureType } from '../../../database/entities/usage-tracking.entity';
import { RateLimitService } from '../../rate-limit/rate-limit.service';
import type { UserContext as AuthUserContext } from '../../auth/types/user-context.type';
import { MOVE_BATCH_CREDIT_SQL } from './constants/batch-run-sql.constants';
import { returningRows } from './utils/returning-rows.util';
import { toRunErrorLog } from './utils/run-error-log.util';

/**
 * The Pro batch-run credit of one run (`batch_tailoring_runs.batch_credit`):
 * charged when the run is queued, given back once if the run ends with no
 * finished job (all failed or cancelled), taken again once if a retry later
 * finishes one. Every move is a conditional update, so repeats do nothing.
 * Credit bookkeeping never fails the run: errors are logged.
 */
@Injectable()
export class BatchRunCreditService {
  private readonly logger = new Logger(BatchRunCreditService.name);

  constructor(
    @InjectRepository(BatchTailoringRun)
    private readonly runRepo: Repository<BatchTailoringRun>,
    private readonly rateLimitService: RateLimitService,
  ) {}

  /** Uses one batch run for a queued run and marks the run as charged. */
  async charge(userContext: AuthUserContext, runId: string): Promise<void> {
    try {
      await this.rateLimitService.recordUsage(
        userContext,
        FeatureType.RESUME_BATCH_GENERATION,
      );
      await this.runRepo.update({ id: runId }, { batch_credit: 'charged' });
    } catch (chargeError) {
      this.logFailure('batch_credit.charge_failed', chargeError, runId);
    }
  }

  /** The run ended with nothing finished: give its batch run back. */
  async refund(runId: string): Promise<void> {
    try {
      const userId = await this.move(runId, 'charged', 'refunded');
      if (!userId) return;
      await this.rateLimitService.releaseUsage(
        userId,
        FeatureType.RESUME_BATCH_GENERATION,
      );
    } catch (refundError) {
      this.logFailure('batch_credit.refund_failed', refundError, runId);
    }
  }

  /** A retry finished a job in a refunded run: take the batch run again. */
  async chargeAgainIfRefunded(
    userContext: AuthUserContext,
    runId: string,
  ): Promise<void> {
    try {
      if (!(await this.move(runId, 'refunded', 'charged'))) return;
      await this.rateLimitService.recordUsage(
        userContext,
        FeatureType.RESUME_BATCH_GENERATION,
      );
    } catch (chargeError) {
      this.logFailure('batch_credit.charge_again_failed', chargeError, runId);
    }
  }

  /** The user id when this call made the move, else null. */
  private async move(
    runId: string,
    from: BatchRunCredit,
    to: BatchRunCredit,
  ): Promise<string | null> {
    const rows = returningRows<{ user_id: string }>(
      await this.runRepo.query(MOVE_BATCH_CREDIT_SQL, [runId, from, to]),
    );
    return rows[0]?.user_id ?? null;
  }

  private logFailure(event: string, error: unknown, runId: string): void {
    this.logger.error(toRunErrorLog(event, error, { runId }));
  }
}
