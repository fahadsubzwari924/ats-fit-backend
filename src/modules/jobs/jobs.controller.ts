import {
  Body,
  Controller,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Post,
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
import { mapJobApplicationToResponse } from '../job-application/mappers/job-application-response.mapper';
import { CreateJobDto } from './dtos/create-job.dto';
import { JobWithFitResponseDto } from './dtos/job-with-fit-response.dto';
import { JobPageService } from './services/job-page.service';
import type { JobWithFit } from './interfaces/job-fit-outcome.interface';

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
  constructor(private readonly jobPageService: JobPageService) {}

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

  private toResponse(jobWithFit: JobWithFit): JobWithFitResponseDto {
    const { job, ...fitOutcome } = jobWithFit;
    return { job: mapJobApplicationToResponse(job), ...fitOutcome };
  }
}
