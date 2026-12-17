import {
  Controller,
  Get,
  Post,
  Put,
  Delete,
  Body,
  Param,
  Query,
  Req,
  UseGuards,
  Logger,
  ParseUUIDPipe,
} from '@nestjs/common';
import {
  ApiTags,
  ApiOperation,
  ApiResponse,
  ApiBearerAuth,
  ApiParam,
} from '@nestjs/swagger';
import { JobApplicationService } from './job-application.service';
import {
  CreateJobApplicationDto,
  UpdateJobApplicationDto,
  JobApplicationQueryDto,
} from './dtos/job-application.dto';
import { JobApplicationStatsQueryDto } from './dtos/job-application-query.dto';
import {
  JobApplicationResponseDto,
  JobApplicationListResponseDto,
  JobApplicationStatsResponseDto,
  JobApplicationTagsResponseDto,
} from './dtos/job-application-response.dto';
import { JwtAuthGuard } from '../auth/jwt.guard';
import { JobApplicationResponseService } from './services/job-application-response.service';
import { RequestWithUserContext } from '../../shared/interfaces/request-user.interface';
import { SelectFields } from '../../shared/decorators/select-fields.decorator';

@ApiTags('Job Applications')
@Controller('job-applications')
@UseGuards(JwtAuthGuard)
@ApiBearerAuth()
export class JobApplicationController {
  private readonly logger = new Logger(JobApplicationController.name);

  constructor(
    private readonly jobApplicationService: JobApplicationService,
    private readonly responseService: JobApplicationResponseService,
  ) {}

  @Post()
  async createJobApplication(
    @Body() dto: CreateJobApplicationDto,
    @Req() request: RequestWithUserContext,
  ): Promise<JobApplicationResponseDto> {
    this.logger.log('Creating job application for:', dto.company_name);

    const userContext = request?.userContext;
    const jobApplication =
      await this.jobApplicationService.createJobApplication({
        user_id: userContext?.userId,
        ...dto,
      });
    return this.responseService.toResponse(jobApplication);
  }

  @Get()
  @ApiOperation({
    summary: 'Get job applications',
    description:
      'List job applications with optional filters: `q` (company/position ILIKE), `status` or `statuses` (comma-separated; if `statuses` is set it takes precedence over `status`), date ranges (`applied_at_from`/`applied_at_to`, `deadline_from`/`deadline_to`, `follow_up_from`/`follow_up_to`, `decision_deadline_from`/`decision_deadline_to`), `priority`, `tag`, `work_mode`, `employment_type`, `job_board_source`, and `company_name`. Supports field selection via `fields` (e.g. ?fields=id,company_name,status).',
  })
  @ApiResponse({
    status: 200,
    description: 'Job applications retrieved successfully',
    type: JobApplicationListResponseDto,
  })
  async getJobApplications(
    @Query() query: JobApplicationQueryDto,
    @SelectFields() fields: string[],
    @Req() request: RequestWithUserContext,
  ): Promise<JobApplicationListResponseDto> {
    this.logger.log('Fetching job applications with query:', query);

    const userContext = request?.userContext;
    const { applications, total } =
      await this.jobApplicationService.getJobApplications({
        user_id: userContext?.userId,
        status: query.status,
        statuses: query.statuses,
        company_name: query.company_name,
        q: query.q,
        priority: query.priority,
        tag: query.tag,
        work_mode: query.work_mode,
        employment_type: query.employment_type,
        job_board_source: query.job_board_source,
        decision_deadline_from: query.decision_deadline_from,
        decision_deadline_to: query.decision_deadline_to,
        applied_at_from: query.applied_at_from,
        applied_at_to: query.applied_at_to,
        deadline_from: query.deadline_from,
        deadline_to: query.deadline_to,
        follow_up_from: query.follow_up_from,
        follow_up_to: query.follow_up_to,
        include_archived: query.include_archived ?? false,
        limit: query.limit || 20,
        offset: query.offset || 0,
        sort_by: query.sort_by || 'created_at',
        sort_order: query.sort_order || 'DESC',
        fields,
      });

    return {
      applications: await this.responseService.toResponses(applications),
      total,
      count: applications.length,
      offset: query.offset || 0,
      limit: query.limit || 20,
    };
  }

  @Get('stats')
  @ApiOperation({
    summary:
      'Application statistics (archived excluded unless include_archived=true)',
  })
  async getJobApplicationStats(
    @Query() query: JobApplicationStatsQueryDto,
    @Req() request: RequestWithUserContext,
  ): Promise<JobApplicationStatsResponseDto> {
    this.logger.log('Generating job application statistics');

    const userContext = request?.userContext;
    return this.jobApplicationService.getJobApplicationStats(
      { userId: userContext?.userId },
      query.include_archived ?? false,
    );
  }

  @Get('tags')
  @ApiOperation({
    summary: 'Get all unique tags',
    description:
      'Returns all unique tag strings used by the authenticated user across all their job applications, sorted alphabetically.',
  })
  @ApiResponse({
    status: 200,
    description: 'Tags retrieved successfully',
    type: JobApplicationTagsResponseDto,
  })
  async getUserTags(
    @Req() request: RequestWithUserContext,
  ): Promise<JobApplicationTagsResponseDto> {
    this.logger.log('Fetching unique tags for user');

    const userId = request.userContext.userId;
    const tags = await this.jobApplicationService.getUserTags(userId);

    return { tags };
  }

  @Get(':id')
  @ApiOperation({
    summary: 'Get job application by ID',
    description:
      'Get detailed job application information by ID with optional field selection. Use the "fields" query parameter to specify which fields to return.',
  })
  @ApiParam({
    name: 'id',
    description: 'Job application ID',
    type: 'string',
    format: 'uuid',
  })
  @ApiResponse({
    status: 200,
    description: 'Job application retrieved successfully',
    type: JobApplicationResponseDto,
  })
  @ApiResponse({
    status: 404,
    description: 'Job application not found',
  })
  async getJobApplicationById(
    @Param('id', ParseUUIDPipe) id: string,
    @SelectFields() fields: string[],
    @Req() request: RequestWithUserContext,
  ): Promise<JobApplicationResponseDto> {
    this.logger.log('Fetching job application by ID:', id);

    const userContext = request?.userContext;
    const application = await this.jobApplicationService.getJobApplicationById(
      id,
      {
        userId: userContext?.userId,
      },
      fields,
    );

    return this.responseService.toResponse(application);
  }

  @Put(':id')
  @ApiOperation({
    summary: 'Update job application',
    description: 'Update job application status and details',
  })
  @ApiParam({
    name: 'id',
    description: 'Job application ID',
    type: 'string',
    format: 'uuid',
  })
  @ApiResponse({
    status: 200,
    description: 'Job application updated successfully',
    type: JobApplicationResponseDto,
  })
  @ApiResponse({
    status: 404,
    description: 'Job application not found',
  })
  async updateJobApplication(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateJobApplicationDto,
    @Req() request: RequestWithUserContext,
  ): Promise<JobApplicationResponseDto> {
    this.logger.log('Updating job application:', id);

    const userContext = request?.userContext;
    const application = await this.jobApplicationService.updateJobApplication(
      id,
      { ...dto },
      { userId: userContext?.userId },
    );
    return this.responseService.toResponse(application);
  }

  @Delete(':id')
  @ApiOperation({
    summary: 'Delete job application',
    description: 'Delete a job application tracking record',
  })
  @ApiParam({
    name: 'id',
    description: 'Job application ID',
    type: 'string',
    format: 'uuid',
  })
  @ApiResponse({
    status: 204,
    description: 'Job application deleted successfully',
  })
  @ApiResponse({
    status: 404,
    description: 'Job application not found',
  })
  async deleteJobApplication(
    @Param('id', ParseUUIDPipe) id: string,
    @Req() request: RequestWithUserContext,
  ): Promise<void> {
    this.logger.log('Deleting job application:', id);

    const userContext = request?.userContext;
    await this.jobApplicationService.deleteJobApplication(id, {
      userId: userContext?.userId,
    });
  }
}
