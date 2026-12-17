import { Injectable, Logger } from '@nestjs/common';
import { GenerationChangesService } from '../generation-detail/services/generation-changes.service';
import { GenerationChangeKind } from '../generation-detail/enums/generation-change.enum';
import type { RunJobChangeCounts } from '../../../database/interfaces/run-job-change-counts.interface';
import { toRunErrorLog } from './utils/run-error-log.util';

/**
 * A finished job's change counts from the same change list the generation
 * detail shows (KB 2). Computed once when the job completes and stored on
 * the job, so snapshots never recompute it. No AI call.
 */
@Injectable()
export class RunJobChangeCountsService {
  private readonly logger = new Logger(RunJobChangeCountsService.name);

  constructor(private readonly generationChanges: GenerationChangesService) {}

  /** Null when the counts can't be read; the job still completes. */
  async countsFor(
    generationId: string,
    userId: string,
  ): Promise<RunJobChangeCounts | null> {
    try {
      const counts = await this.generationChanges.countsFor(
        generationId,
        userId,
      );
      return {
        keywordsAdded: counts.keywordsAdded,
        sectionsChanged: counts.sectionsChanged,
        bulletsChanged: counts.byKind[GenerationChangeKind.BULLET] ?? 0,
      };
    } catch (countError) {
      this.logger.warn(
        toRunErrorLog('batch_v2.change_counts_failed', countError, {
          generationId,
        }),
      );
      return null;
    }
  }
}
