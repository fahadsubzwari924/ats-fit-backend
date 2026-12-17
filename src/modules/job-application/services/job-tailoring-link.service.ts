import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, Repository } from 'typeorm';
import { JobApplication } from '../../../database/entities/job-application.entity';
import { ResumeGeneration } from '../../../database/entities/resume-generations.entity';
import { NotFoundException } from '../../../shared/exceptions/custom-http-exceptions';
import { ERROR_CODES } from '../../../shared/constants/error-codes';
import { JobApplicationService } from '../job-application.service';
import { TAILORED_HISTORY_NOTE } from '../constants/job-tailoring.constants';
import type {
  IAttachGenerationToJob,
  ITrackTailoringApplication,
} from '../interfaces/track-tailoring-application.interface';
import type { IJobApplicationStatusHistoryEntry } from '../interfaces/job-application-status-history.interface';

export const JOB_NOT_FOUND_MESSAGE = 'Job not found';

/**
 * Links tailored resumes to jobs (job_applications rows).
 *
 * A job may have many generations (`resume_generations.job_application_id`);
 * `job_applications.resume_generation_id` always points at the latest one,
 * so the partial unique index on it still holds.
 */
@Injectable()
export class JobTailoringLinkService {
  private readonly logger = new Logger(JobTailoringLinkService.name);

  constructor(
    @InjectRepository(JobApplication)
    private readonly jobApplicationRepository: Repository<JobApplication>,
    private readonly dataSource: DataSource,
    private readonly jobApplicationService: JobApplicationService,
  ) {}

  /** Another user's job gets the same 404 so its existence is not revealed. */
  async assertOwnedJob(
    jobApplicationId: string,
    userId: string | undefined,
  ): Promise<JobApplication> {
    const job = userId
      ? await this.jobApplicationRepository.findOne({
          where: { id: jobApplicationId, user_id: userId },
        })
      : null;
    if (!job) {
      throw new NotFoundException(JOB_NOT_FOUND_MESSAGE, ERROR_CODES.NOT_FOUND);
    }
    return job;
  }

  /**
   * After a successful tailoring: attach the generation to the given job, or
   * (no job id, or the job was deleted meanwhile) track it as a new saved
   * job like before.
   */
  async recordTailoredGeneration(
    input: ITrackTailoringApplication,
  ): Promise<JobApplication | null> {
    if (input.jobApplicationId) {
      const attachedJob = await this.attachGenerationToJob({
        userId: input.userId,
        jobApplicationId: input.jobApplicationId,
        resumeGenerationId: input.resumeGenerationId,
      });
      if (attachedJob) return attachedJob;
      this.logger.warn(
        `Job ${input.jobApplicationId} no longer exists for user ${input.userId}; tracking generation ${input.resumeGenerationId} as a new job`,
      );
    }
    return this.jobApplicationService.trackTailoringApplication({
      ...input,
      jobApplicationId: undefined,
    });
  }

  /**
   * Returns the updated job, or `null` when the user has no such job.
   */
  async attachGenerationToJob(
    input: IAttachGenerationToJob,
  ): Promise<JobApplication | null> {
    return this.dataSource.transaction(async (manager) => {
      const job = await manager.findOne(JobApplication, {
        where: { id: input.jobApplicationId, user_id: input.userId },
        lock: { mode: 'pessimistic_write' },
      });
      if (!job) return null;

      await manager.update(
        ResumeGeneration,
        { id: input.resumeGenerationId, user_id: input.userId },
        { job_application_id: job.id },
      );

      const statusHistory = this.appendTailoredNote(job, input.userId);
      await manager.update(
        JobApplication,
        { id: job.id },
        {
          resume_generation_id: input.resumeGenerationId,
          status_history: statusHistory,
        },
      );
      return {
        ...job,
        resume_generation_id: input.resumeGenerationId,
        status_history: statusHistory,
      };
    });
  }

  private appendTailoredNote(
    job: JobApplication,
    userId: string,
  ): IJobApplicationStatusHistoryEntry[] {
    const entry: IJobApplicationStatusHistoryEntry = {
      from: job.status,
      to: job.status,
      changed_at: new Date().toISOString(),
      changed_by_user_id: userId,
      note: TAILORED_HISTORY_NOTE,
    };
    return [...(job.status_history ?? []), entry];
  }
}
