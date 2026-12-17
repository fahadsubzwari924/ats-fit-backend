import { Injectable } from '@nestjs/common';
import {
  ApplicationSource,
  ApplicationStatus,
  JobApplication,
} from '../../../database/entities/job-application.entity';
import { JobApplicationService } from '../../job-application/job-application.service';
import { JobTailoringLinkService } from '../../job-application/services/job-tailoring-link.service';
import { BadRequestException } from '../../../shared/exceptions/custom-http-exceptions';
import { ERROR_CODES } from '../../../shared/constants/error-codes';
import type { UserContext } from '../../resume-tailoring/interfaces/user-context.interface';
import { JobFitService } from './job-fit.service';
import { JobDetailsFillService } from './job-details-fill.service';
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
    private readonly jobDetailsFill: JobDetailsFillService,
  ) {}

  /**
   * Saves the job first, then checks its fit; the job stays saved either
   * way. Position / company the user left empty are stored as '' (the
   * columns are NOT NULL) and filled from the fit check when it read them.
   */
  async createJob(input: CreateJobInput): Promise<JobWithFit> {
    const job = await this.jobApplicationService.createJobApplication({
      user_id: input.userContext.userId,
      company_name: input.companyName ?? '',
      job_position: input.jobPosition ?? '',
      job_description: input.jobDescription,
      job_url: input.jobUrl,
      application_source: ApplicationSource.JOB_PAGE,
      status: ApplicationStatus.WISHLIST,
    });
    return this.checkFitAndFillDetails(job, input.userContext);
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
    return this.checkFitAndFillDetails(job, userContext);
  }

  private async checkFitAndFillDetails(
    job: JobApplication,
    userContext: UserContext,
  ): Promise<JobWithFit> {
    const fitOutcome = await this.jobFitService.checkAndSaveFit(
      job,
      userContext,
    );
    const detailsStatus = await this.jobDetailsFill.fillEmptyDetails(
      job,
      fitOutcome.fit,
    );
    return { job, ...fitOutcome, ...detailsStatus };
  }
}
