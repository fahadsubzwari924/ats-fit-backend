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
import { PastResumesService } from '../services/past-resumes.service';
import type {
  PastResumeDetail,
  PastResumeList,
} from '../interfaces/past-resume.interface';

/** The "Past resumes" tab of My resume (archived resumes of the user). */
@ApiTags('Users')
@Controller('users/past-resumes')
@UseGuards(JwtAuthGuard)
@ApiBearerAuth()
export class PastResumesController {
  constructor(private readonly pastResumesService: PastResumesService) {}

  @Get()
  @ApiOperation({
    summary: 'List archived resumes, newest archived first',
    description:
      'items[]: extractId (use as archivedExtractId to restore), fileName, uploadedAt, archivedAt, restorableUntil, canRestore, deletesAt, fileSize, pageCount (null: not stored yet), questionsAnswered, questionsTotal',
  })
  @ApiResponse({ status: 200, description: '{ items: PastResume[] }' })
  listPastResumes(
    @Req() request: RequestWithUserContext,
  ): Promise<PastResumeList> {
    return this.pastResumesService.listPastResumes(request.userContext.userId);
  }

  @Get(':extractId')
  @ApiOperation({
    summary: 'The old paper of an archived resume, for the preview',
    description:
      'extractId, fileName, archivedAt, structuredContent and answeredQuestions[] (questionText, answer)',
  })
  @ApiParam({ name: 'extractId', format: 'uuid' })
  @ApiResponse({ status: 200, description: 'PastResumeDetail' })
  @ApiResponse({
    status: 404,
    description: 'Not an archived resume of this user',
  })
  getPastResume(
    @Param('extractId', ParseUUIDPipe) extractId: string,
    @Req() request: RequestWithUserContext,
  ): Promise<PastResumeDetail> {
    return this.pastResumesService.getPastResume(
      request.userContext.userId,
      extractId,
    );
  }
}
