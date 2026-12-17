import { Injectable } from '@nestjs/common';
import {
  ApplicationSource,
  ApplicationStatus,
} from '../../../database/entities/job-application.entity';
import { JobApplicationService } from '../../job-application/job-application.service';
import { JobTailoringLinkService } from '../../job-application/services/job-tailoring-link.service';
import { BadRequestException } from '../../../shared/exceptions/custom-http-exceptions';
import { ERROR_CODES } from '../../../shared/constants/error-codes';
import type { UserContext } from '../../resume-tailoring/interfaces/user-context.interface';
import { JobFitService } from './job-fit.service';
import type { CreateJobInput } from '../interfaces/create-job-input.interface';
import type { JobWithFit } from '../interfaces/job-fit-outcome.interface';

export const JOB_DESCRIPTION_REQUIRED_MESSAGE =
  'This job has no description, so its fit cannot be checked.';

/**
 * A job (a `job_applications` row) exists before tailoring: pasting a job
 * description saves it as a Saved (wishlist) job and stores its fit.
 */
@Injectable()
export class JobPageService {
  constructor(
    private readonly jobApplicationService: JobApplicationService,
    private readonly jobTailoringLink: JobTailoringLinkService,
    private readonly jobFitService: JobFitService,
  ) {}

  /** Saves the job first, then checks its fit; the job stays saved either way. */
  async createJob(input: CreateJobInput): Promise<JobWithFit> {
    const job = await this.jobApplicationService.createJobApplication({
      user_id: input.userContext.userId,
      company_name: input.companyName,
      job_position: input.jobPosition,
      job_description: input.jobDescription,
      job_url: input.jobUrl,
      application_source: ApplicationSource.JOB_PAGE,
      status: ApplicationStatus.WISHLIST,
    });
    const fitOutcome = await this.jobFitService.checkAndSaveFit(
      job,
      input.userContext,
    );
    return { job, ...fitOutcome };
  }

  /** Re-runs the fit for one of the caller's jobs that has a description. */
  async recheckFit(
    jobApplicationId: string,
    userContext: UserContext,
  ): Promise<JobWithFit> {
    const job = await this.jobTailoringLink.assertOwnedJob(
      jobApplicationId,
      userContext.userId,
    );
    if (!job.job_description?.trim()) {
      throw new BadRequestException(
        JOB_DESCRIPTION_REQUIRED_MESSAGE,
        ERROR_CODES.JOB_DESCRIPTION_REQUIRED,
      );
    }
    const fitOutcome = await this.jobFitService.checkAndSaveFit(
      job,
      userContext,
    );
    return { job, ...fitOutcome };
  }
}
