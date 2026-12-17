import {
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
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
import { JwtAuthGuard } from '../../auth/jwt.guard';
import { RequestWithUserContext } from '../../../shared/interfaces/request-user.interface';
import { JobListService } from '../services/job-list.service';
import type { JobListItem } from '../interfaces/job-list-item.interface';

/**
 * Lives in the jobs module (not JobApplicationModule) because it returns the
 * jobs-list item shape, and JobsModule already depends on JobApplicationModule.
 */
@ApiTags('Job Applications')
@Controller('job-applications')
@UseGuards(JwtAuthGuard)
@ApiBearerAuth()
export class JobByGenerationController {
  constructor(private readonly jobListService: JobListService) {}

  @Get('by-generation/:generationId')
  @ApiOperation({
    summary:
      'The job a tailored resume was made for (same shape as a GET /jobs item)',
  })
  @ApiParam({ name: 'generationId', format: 'uuid' })
  @ApiResponse({
    status: 200,
    description: 'The job, camelCase like GET /jobs items',
  })
  @ApiResponse({
    status: 404,
    description: 'No such generation or job for this user',
  })
  async getJobByGeneration(
    @Param('generationId', ParseUUIDPipe) generationId: string,
    @Req() request: RequestWithUserContext,
  ): Promise<JobListItem> {
    return this.jobListService.getJobByGeneration(
      request.userContext.userId,
      generationId,
    );
  }
}
