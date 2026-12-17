import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { JobApplication } from '../../../database/entities/job-application.entity';
import { findOwnedJobOrThrow } from '../utils/find-owned-job';

/**
 * Archive hides a job from lists and stats without deleting anything (T2).
 * Both calls are idempotent: archiving twice keeps the first date.
 */
@Injectable()
export class JobApplicationArchiveService {
  constructor(
    @InjectRepository(JobApplication)
    private readonly jobApplicationRepository: Repository<JobApplication>,
  ) {}

  async archive(
    jobApplicationId: string,
    userId: string,
    now: Date = new Date(),
  ): Promise<JobApplication> {
    const job = await findOwnedJobOrThrow(
      this.jobApplicationRepository,
      jobApplicationId,
      userId,
    );
    if (job.archived_at) return job;
    await this.jobApplicationRepository.update(
      { id: job.id },
      { archived_at: now },
    );
    return { ...job, archived_at: now };
  }

  async unarchive(
    jobApplicationId: string,
    userId: string,
  ): Promise<JobApplication> {
    const job = await findOwnedJobOrThrow(
      this.jobApplicationRepository,
      jobApplicationId,
      userId,
    );
    if (!job.archived_at) return job;
    await this.jobApplicationRepository.update(
      { id: job.id },
      { archived_at: null },
    );
    return { ...job, archived_at: null };
  }
}
