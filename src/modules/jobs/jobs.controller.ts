import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiOperation,
  ApiParam,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';
import { JwtAuthGuard } from '../auth/jwt.guard';
import { TransformUserContext } from '../../shared/decorators/transform-user-context.decorator';
import { RequestWithUserContext } from '../../shared/interfaces/request-user.interface';
import type { UserContext as ResumeUserContext } from '../resume-tailoring/interfaces/user-context.interface';
import { JobApplicationResponseService } from '../job-application/services/job-application-response.service';
import { CreateJobDto } from './dtos/create-job.dto';
import { JobWithFitResponseDto } from './dtos/job-with-fit-response.dto';
import { JobPageService } from './services/job-page.service';
import { JobListService } from './services/job-list.service';
import { JobListQueryDto } from './dtos/job-list-query.dto';
import { JobListResponseDto } from './dtos/job-list-response.dto';
import { JobListSort } from './enums/job-list-sort.enum';
import { JOB_LIST_DEFAULT_LIMIT } from './constants/job-list.constants';
import type { JobListFilters } from './interfaces/job-list-filters.interface';
import type { JobWithFit } from './interfaces/job-fit-outcome.interface';
import type { JobListItem } from './interfaces/job-list-item.interface';

/**
 * Jobs = `job_applications` rows; the job page id is the application id.
 *
 * No `@RateLimitFeature` here on purpose: a used-up fit-check limit must not
 * block saving the job. `JobRelevanceService` enforces the limit itself and
 * the response reports `fitUnavailableReason: limit_reached`.
 */
@ApiTags('Jobs')
@Controller('jobs')
@UseGuards(JwtAuthGuard)
@ApiBearerAuth()
export class JobsController {
  constructor(
    private readonly jobPageService: JobPageService,
    private readonly jobListService: JobListService,
    private readonly responseService: JobApplicationResponseService,
  ) {}

  @Get()
  @ApiOperation({
    summary:
      "List the signed-in user's jobs (Home, Jobs page, tracker, sidebar count, ⌘K)",
  })
  @ApiResponse({ status: 200, type: JobListResponseDto })
  async listJobs(
    @Query() query: JobListQueryDto,
    @Req() request: RequestWithUserContext,
  ): Promise<JobListResponseDto> {
    return this.jobListService.listJobs(
      request.userContext.userId,
      this.toFilters(query),
    );
  }

  @Get(':id')
  @ApiOperation({
    summary:
      'One job for the job page (same shape as a GET /jobs item: fit, latest tailored resume, active run, next step)',
  })
  @ApiParam({ name: 'id', format: 'uuid' })
  @ApiResponse({ status: 200, description: 'The job, like a GET /jobs item' })
  @ApiResponse({ status: 404, description: 'Job not found' })
  async getJob(
    @Param('id', ParseUUIDPipe) id: string,
    @Req() request: RequestWithUserContext,
  ): Promise<JobListItem> {
    return this.jobListService.getJob(request.userContext.userId, id);
  }

  @Post()
  @TransformUserContext()
  @ApiOperation({
    summary: 'Save a job from a pasted description and check its fit',
  })
  @ApiResponse({ status: 201, type: JobWithFitResponseDto })
  async createJob(
    @Body() dto: CreateJobDto,
    @Req() request: RequestWithUserContext,
  ): Promise<JobWithFitResponseDto> {
    const jobWithFit = await this.jobPageService.createJob({
      userContext: request.userContext as ResumeUserContext,
      jobDescription: dto.jobDescription,
      jobPosition: dto.jobPosition,
      companyName: dto.companyName,
      jobUrl: dto.jobUrl,
    });
    return this.toResponse(jobWithFit);
  }

  @Post(':id/fit')
  @HttpCode(HttpStatus.OK)
  @TransformUserContext()
  @ApiOperation({ summary: 'Re-run the fit check for a saved job' })
  @ApiParam({ name: 'id', format: 'uuid' })
  @ApiResponse({ status: 200, type: JobWithFitResponseDto })
  @ApiResponse({ status: 400, description: 'The job has no description' })
  @ApiResponse({ status: 404, description: 'Job not found' })
  async recheckFit(
    @Param('id', ParseUUIDPipe) id: string,
    @Req() request: RequestWithUserContext,
  ): Promise<JobWithFitResponseDto> {
    const jobWithFit = await this.jobPageService.recheckFit(
      id,
      request.userContext as ResumeUserContext,
    );
    return this.toResponse(jobWithFit);
  }

  private toFilters(query: JobListQueryDto): JobListFilters {
    return {
      q: query.q,
      statuses: query.status,
      stages: query.stage,
      tailored: query.tailored,
      needsYou: query.needs_you,
      includeArchived: query.include_archived ?? false,
      sort: query.sort ?? JobListSort.NEXT_STEP,
      order: query.order,
      limit: query.limit ?? JOB_LIST_DEFAULT_LIMIT,
      offset: query.offset ?? 0,
    };
  }

  private async toResponse(
    jobWithFit: JobWithFit,
  ): Promise<JobWithFitResponseDto> {
    const { job, ...fitOutcome } = jobWithFit;
    return { job: await this.responseService.toResponse(job), ...fitOutcome };
  }
}
