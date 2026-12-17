import {
  Body,
  Controller,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Patch,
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
import { JobApplicationStatusService } from '../services/job-application-status.service';
import { JobApplicationArchiveService } from '../services/job-application-archive.service';
import { JobApplicationResponseService } from '../services/job-application-response.service';
import { ChangeJobApplicationStatusDto } from '../dtos/change-job-application-status.dto';
import { JobApplicationResponseDto } from '../dtos/job-application-response.dto';

@ApiTags('Job Applications')
@Controller('job-applications/:id')
@UseGuards(JwtAuthGuard)
@ApiBearerAuth()
@ApiParam({ name: 'id', format: 'uuid' })
@ApiResponse({ status: 404, description: 'Job application not found' })
export class JobApplicationStatusController {
  constructor(
    private readonly statusService: JobApplicationStatusService,
    private readonly archiveService: JobApplicationArchiveService,
    private readonly responseService: JobApplicationResponseService,
  ) {}

  @Patch('status')
  @ApiOperation({
    summary: 'Change status with an effective date (Mark as Applied)',
  })
  @ApiResponse({ status: 200, type: JobApplicationResponseDto })
  async changeStatus(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ChangeJobApplicationStatusDto,
    @Req() request: RequestWithUserContext,
  ): Promise<JobApplicationResponseDto> {
    const job = await this.statusService.changeStatus(
      id,
      request.userContext.userId,
      dto,
    );
    return this.responseService.toResponse(job);
  }

  @Post('status/undo')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary:
      'Undo your last status change (within 60 s): restores status, applied_at and follow_up_date and removes its history entry',
  })
  @ApiResponse({ status: 200, type: JobApplicationResponseDto })
  @ApiResponse({
    status: 409,
    description:
      'Nothing to undo (code ERR_STATUS_UNDO_NOTHING_TO_UNDO) or the 60 s window passed (ERR_STATUS_UNDO_WINDOW_PASSED)',
  })
  async undoStatusChange(
    @Param('id', ParseUUIDPipe) id: string,
    @Req() request: RequestWithUserContext,
  ): Promise<JobApplicationResponseDto> {
    const job = await this.statusService.undoLastStatusChange(
      id,
      request.userContext.userId,
    );
    return this.responseService.toResponse(job);
  }

  @Post('archive')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Archive (hide from lists and stats; nothing deleted)',
  })
  @ApiResponse({ status: 200, type: JobApplicationResponseDto })
  async archive(
    @Param('id', ParseUUIDPipe) id: string,
    @Req() request: RequestWithUserContext,
  ): Promise<JobApplicationResponseDto> {
    const job = await this.archiveService.archive(
      id,
      request.userContext.userId,
    );
    return this.responseService.toResponse(job);
  }

  @Post('unarchive')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Bring an archived job back' })
  @ApiResponse({ status: 200, type: JobApplicationResponseDto })
  async unarchive(
    @Param('id', ParseUUIDPipe) id: string,
    @Req() request: RequestWithUserContext,
  ): Promise<JobApplicationResponseDto> {
    const job = await this.archiveService.unarchive(
      id,
      request.userContext.userId,
    );
    return this.responseService.toResponse(job);
  }
}
