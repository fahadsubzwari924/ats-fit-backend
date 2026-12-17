import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { IsNull, Repository } from 'typeorm';
import { BatchTailoringRun } from '../../../database/entities/batch-tailoring-run.entity';
import { BatchRunSnapshotBuilder } from './batch-run-snapshot.builder';
import { ResumeReadTrayRepository } from './repositories/resume-read-tray.repository';
import { toResumeReadTrayItem } from './mappers/resume-read-tray.mapper';
import { CoverLetterTrayRepository } from './repositories/cover-letter-tray.repository';
import { toCoverLetterTrayItem } from './mappers/cover-letter-tray.mapper';
import { TAILORING_RUN_TRAY_MAX_ITEMS } from './constants/tailoring-runs.constants';
import type {
  TailoringRunTrayItem,
  TrayItem,
  TrayList,
  TrayListOptions,
} from './interfaces/tailoring-run-tray.interface';

const ACTIVE_RUN_STATUSES = ['queued', 'processing'];
const ACTIVE_READ_STATUSES = ['queued', 'processing'];

/**
 * The jobs tray (J4): the user's tailoring runs and resume reads from a
 * recent window, and the cover letters being written, newest first, without the ones they dismissed. Only the
 * caller's own work is ever listed.
 */
@Injectable()
export class TailoringRunTrayService {
  constructor(
    @InjectRepository(BatchTailoringRun)
    private readonly runRepo: Repository<BatchTailoringRun>,
    private readonly snapshotBuilder: BatchRunSnapshotBuilder,
    private readonly resumeReads: ResumeReadTrayRepository,
    private readonly coverLetters: CoverLetterTrayRepository,
  ) {}

  async list(userId: string, options: TrayListOptions): Promise<TrayList> {
    const [runItems, readMessages, letters] = await Promise.all([
      this.listRuns(userId, options),
      this.resumeReads.findRecent(userId, options.sinceMs, options.activeOnly),
      this.coverLetters.findWriting(userId),
    ]);
    const items: TrayItem[] = [
      ...runItems,
      ...readMessages.map(toResumeReadTrayItem),
      ...letters.map(toCoverLetterTrayItem),
    ].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    return { items, activeCount: items.filter(isActive).length };
  }

  /** `created_at` is zone-less, set by the database: compared with LOCALTIMESTAMP. */
  private async listRuns(
    userId: string,
    { activeOnly, sinceMs }: TrayListOptions,
  ): Promise<TailoringRunTrayItem[]> {
    const query = this.runRepo
      .createQueryBuilder('run')
      .where('run.user_id = :userId', { userId })
      .andWhere({ dismissed_at: IsNull() })
      .andWhere(
        'run.created_at > LOCALTIMESTAMP - make_interval(secs => :windowSeconds)',
        { windowSeconds: Math.floor(sinceMs / 1000) },
      )
      .orderBy('run.created_at', 'DESC')
      .take(TAILORING_RUN_TRAY_MAX_ITEMS);
    if (activeOnly) {
      query.andWhere('run.status IN (:...activeStatuses)', {
        activeStatuses: ACTIVE_RUN_STATUSES,
      });
    }
    const runs = await query.getMany();
    const snapshots = await this.snapshotBuilder.build(runs, userId);
    return snapshots.map((snapshot) => ({
      kind: 'tailoring',
      id: snapshot.runId,
      ...snapshot,
    }));
  }
}

function isActive(item: TrayItem): boolean {
  if (item.kind === 'cover_letter') return true;
  return item.kind === 'tailoring'
    ? ACTIVE_RUN_STATUSES.includes(item.status)
    : ACTIVE_READ_STATUSES.includes(item.status);
}
