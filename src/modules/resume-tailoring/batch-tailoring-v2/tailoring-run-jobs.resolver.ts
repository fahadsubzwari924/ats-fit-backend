import { Injectable } from '@nestjs/common';
import { JobTailoringLinkService } from '../../job-application/services/job-tailoring-link.service';
import { JobPageService } from '../../jobs/services/job-page.service';
import { JobApplication } from '../../../database/entities/job-application.entity';
import { BadRequestException } from '../../../shared/exceptions/custom-http-exceptions';
import { ERROR_CODES } from '../../../shared/constants/error-codes';
import { JOB_INPUT_LIMITS as LIMITS } from '../../../shared/constants/job-input-limits.constants';
import type { UserContext as ResumeUserContext } from '../interfaces/user-context.interface';
import type { UserContext as AuthUserContext } from '../../auth/types/user-context.type';
import type { TailoringRunJobDto } from './dto/create-tailoring-run.dto';
import type { ResolvedRunJob } from './interfaces/tailoring-run.interface';

const JOB_DETAILS_REQUIRED_MESSAGE = `This job needs a position, a company and a job description (${LIMITS.DESCRIPTION_MIN_LENGTH}–${LIMITS.DESCRIPTION_MAX_LENGTH} characters) before it can be tailored.`;
const DUPLICATE_JOB_MESSAGE = 'The same job appears more than once in the run.';

const isWithin = (value: string, min: number, max: number): boolean =>
  value.trim().length >= min && value.length <= max;

/**
 * Turns the jobs of a run request into job applications (J1): a saved job
 * is checked for ownership (404 otherwise) and for usable details; a pasted
 * job is saved first through `POST /jobs`'s service (fit included), so every
 * run job tailors for a job. Saved jobs are all checked before any pasted
 * job is created.
 */
@Injectable()
export class TailoringRunJobsResolver {
  constructor(
    private readonly jobTailoringLink: JobTailoringLinkService,
    private readonly jobPageService: JobPageService,
  ) {}

  async resolve(
    userContext: AuthUserContext,
    jobs: TailoringRunJobDto[],
  ): Promise<ResolvedRunJob[]> {
    this.assertNoDuplicates(jobs);
    const savedJobs = new Map<string, ResolvedRunJob>();
    for (const { jobApplicationId } of jobs) {
      if (!jobApplicationId) continue;
      const job = await this.jobTailoringLink.assertOwnedJob(
        jobApplicationId,
        userContext.userId,
      );
      savedJobs.set(jobApplicationId, this.toRunJob(job));
    }

    const resolved: ResolvedRunJob[] = [];
    for (const job of jobs) {
      resolved.push(
        job.jobApplicationId
          ? savedJobs.get(job.jobApplicationId)
          : await this.savePastedJob(userContext, job),
      );
    }
    return resolved;
  }

  private async savePastedJob(
    userContext: AuthUserContext,
    job: TailoringRunJobDto,
  ): Promise<ResolvedRunJob> {
    const { job: saved } = await this.jobPageService.createJob({
      userContext: userContext as unknown as ResumeUserContext,
      jobDescription: job.jobDescription ?? '',
      jobPosition: job.jobPosition,
      companyName: job.companyName,
      jobUrl: job.jobUrl,
    });
    return this.toRunJob(saved);
  }

  private toRunJob(job: JobApplication): ResolvedRunJob {
    const description = job.job_description ?? '';
    const position = job.job_position ?? '';
    const company = job.company_name ?? '';
    const isUsable =
      isWithin(
        description,
        LIMITS.DESCRIPTION_MIN_LENGTH,
        LIMITS.DESCRIPTION_MAX_LENGTH,
      ) &&
      isWithin(
        position,
        LIMITS.POSITION_MIN_LENGTH,
        LIMITS.POSITION_MAX_LENGTH,
      ) &&
      isWithin(
        company,
        LIMITS.COMPANY_NAME_MIN_LENGTH,
        LIMITS.COMPANY_NAME_MAX_LENGTH,
      );
    if (!isUsable) {
      throw new BadRequestException(
        JOB_DETAILS_REQUIRED_MESSAGE,
        ERROR_CODES.JOB_DETAILS_REQUIRED,
        undefined,
        { jobApplicationId: job.id },
      );
    }
    return {
      jobApplicationId: job.id,
      jobPosition: position,
      companyName: company,
      jobDescription: description,
    };
  }

  private assertNoDuplicates(jobs: TailoringRunJobDto[]): void {
    const ids = jobs
      .map((job) => job.jobApplicationId)
      .filter((id): id is string => Boolean(id));
    if (new Set(ids).size !== ids.length) {
      throw new BadRequestException(
        DUPLICATE_JOB_MESSAGE,
        ERROR_CODES.BAD_REQUEST,
      );
    }
  }
}
