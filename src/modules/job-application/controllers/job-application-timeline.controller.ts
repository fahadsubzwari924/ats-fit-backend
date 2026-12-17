import {
  Body,
  Controller,
  Delete,
  Get,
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
import { JwtAuthGuard } from '../../auth/jwt.guard';
import { RequestWithUserContext } from '../../../shared/interfaces/request-user.interface';
import { JobApplicationTimelineService } from '../services/job-application-timeline.service';
import { JobApplicationEventService } from '../services/job-application-event.service';
import {
  CreateJobApplicationEventDto,
  JobTimelineEventResponseDto,
  JobTimelineResponseDto,
} from '../dtos/job-application-timeline.dto';

@ApiTags('Job Applications')
@Controller('job-applications/:id')
@UseGuards(JwtAuthGuard)
@ApiBearerAuth()
@ApiParam({ name: 'id', format: 'uuid' })
@ApiResponse({ status: 404, description: 'Job application not found' })
export class JobApplicationTimelineController {
  constructor(
    private readonly timelineService: JobApplicationTimelineService,
    private readonly eventService: JobApplicationEventService,
  ) {}

  @Get('timeline')
  @ApiOperation({ summary: "The job's timeline, oldest first" })
  @ApiResponse({ status: 200, type: JobTimelineResponseDto })
  async getTimeline(
    @Param('id', ParseUUIDPipe) id: string,
    @Req() request: RequestWithUserContext,
  ): Promise<JobTimelineResponseDto> {
    return this.timelineService.getTimeline(id, request.userContext.userId);
  }

  @Post('events')
  @ApiOperation({ summary: 'Add an update (a dated free-text event)' })
  @ApiResponse({ status: 201, type: JobTimelineEventResponseDto })
  async addEvent(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: CreateJobApplicationEventDto,
    @Req() request: RequestWithUserContext,
  ): Promise<JobTimelineEventResponseDto> {
    return this.eventService.addEvent(id, request.userContext.userId, dto);
  }

  @Delete('events/:eventId')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Delete an update' })
  async deleteEvent(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('eventId', ParseUUIDPipe) eventId: string,
    @Req() request: RequestWithUserContext,
  ): Promise<void> {
    await this.eventService.deleteEvent(
      id,
      eventId,
      request.userContext.userId,
    );
  }
}
