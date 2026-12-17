import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { JobApplication } from '../../../database/entities/job-application.entity';
import type { JobRelevanceResult } from '../../job-relevance/interfaces/job-relevance.interface';
import type { JobDetailsStatus } from '../interfaces/job-details-status.interface';

type JobDetailsUpdate = Partial<
  Pick<JobApplication, 'job_position' | 'company_name'>
>;

/**
 * Fills a job's empty position / company from what the fit check read in
 * the job description. Values the user typed always win. Never reads the
 * job URL: when the fit check could not read them, the user types them
 * (`PUT /job-applications/:id`).
 */
@Injectable()
export class JobDetailsFillService {
  private readonly logger = new Logger(JobDetailsFillService.name);

  constructor(
    @InjectRepository(JobApplication)
    private readonly jobApplicationRepository: Repository<JobApplication>,
  ) {}

  /** Saves the filled fields on the row and on `job` (mutated in place). */
  async fillEmptyDetails(
    job: JobApplication,
    fit: JobRelevanceResult | null,
  ): Promise<JobDetailsStatus> {
    const update = this.buildUpdate(job, fit);
    const isSaved = await this.saveUpdate(job, update);
    return {
      detailsFromDescription: {
        jobPosition: isSaved && update.job_position !== undefined,
        companyName: isSaved && update.company_name !== undefined,
      },
      detailsNeeded: isBlank(job.job_position) || isBlank(job.company_name),
    };
  }

  private buildUpdate(
    job: JobApplication,
    fit: JobRelevanceResult | null,
  ): JobDetailsUpdate {
    const update: JobDetailsUpdate = {};
    const jobPosition = fit?.jobPosition?.trim();
    const companyName = fit?.companyName?.trim();
    if (isBlank(job.job_position) && jobPosition) {
      update.job_position = jobPosition;
    }
    if (isBlank(job.company_name) && companyName) {
      update.company_name = companyName;
    }
    return update;
  }

  /** A failed write is logged; the fields then stay empty for the user. */
  private async saveUpdate(
    job: JobApplication,
    update: JobDetailsUpdate,
  ): Promise<boolean> {
    if (Object.keys(update).length === 0) return false;
    try {
      await this.jobApplicationRepository.update({ id: job.id }, update);
      Object.assign(job, update);
      return true;
    } catch (error) {
      this.logger.error(
        `Failed to save job details for job ${job.id}`,
        error instanceof Error ? error.stack : String(error),
      );
      return false;
    }
  }
}

function isBlank(value: string | null | undefined): boolean {
  return !value?.trim();
}
