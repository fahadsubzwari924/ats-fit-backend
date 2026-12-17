import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { BatchTailoringJob } from '../../../database/entities/batch-tailoring-job.entity';
import { BatchTailoringRun } from '../../../database/entities/batch-tailoring-run.entity';
import { User } from '../../../database/entities/user.entity';
import { toRunSnapshot } from './mappers/batch-run-snapshot.mapper';
import type { SnapshotEvent } from './interfaces/batch-sse-event.interface';

/** Generation columns a snapshot result needs (not the big text columns). */
const GENERATION_SNAPSHOT_COLUMNS = [
  'generation.id',
  'generation.keywords_added',
  'generation.changes_diff',
  'generation.matchScoreBefore',
  'generation.matchScoreAfter',
  'generation.effectiveMatchScoreAfter',
];

/**
 * Builds run snapshots (batch v2 status, the runs endpoints and the jobs
 * tray) with one query for all the runs' jobs, whatever the number of runs.
 */
@Injectable()
export class BatchRunSnapshotBuilder {
  constructor(
    @InjectRepository(BatchTailoringJob)
    private readonly jobRepo: Repository<BatchTailoringJob>,
    @InjectRepository(User)
    private readonly userRepo: Repository<User>,
  ) {}

  /** Snapshots of one user's runs, in the order given. */
  async build(
    runs: BatchTailoringRun[],
    userId: string,
  ): Promise<SnapshotEvent[]> {
    if (!runs.length) return [];
    const [jobs, candidateName] = await Promise.all([
      this.findJobs(runs.map((run) => run.id)),
      this.findCandidateName(userId),
    ]);
    return runs.map((run) =>
      toRunSnapshot(
        run,
        jobs.filter((job) => job.batch_id === run.id),
        candidateName,
      ),
    );
  }

  private findJobs(runIds: string[]): Promise<BatchTailoringJob[]> {
    return this.jobRepo
      .createQueryBuilder('job')
      .leftJoin('job.resume_generation', 'generation')
      .addSelect(GENERATION_SNAPSHOT_COLUMNS)
      .where('job.batch_id IN (:...runIds)', { runIds })
      .orderBy('job.job_index', 'ASC')
      .getMany();
  }

  /**
   * Account name used for the download filename, so a snapshot names the
   * file exactly as the live `job_completed` event did.
   */
  private async findCandidateName(userId: string): Promise<string> {
    const user = await this.userRepo.findOne({
      where: { id: userId },
      select: ['full_name'],
    });
    return user?.full_name ?? '';
  }
}
