import { Controller, Get, Req, UseGuards } from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiOperation,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';
import { JwtAuthGuard } from '../../auth/jwt.guard';
import { RequestWithUserContext } from '../../../shared/interfaces/request-user.interface';
import { ResumeDownloadService } from '../services/resume-download.service';
import type { ResumeDownloadLink } from '../interfaces/resume-download.interface';

/** The user's current (active) resume file. */
@ApiTags('Users')
@Controller('users/resumes/active')
@UseGuards(JwtAuthGuard)
@ApiBearerAuth()
export class ActiveResumeController {
  constructor(private readonly resumeDownloadService: ResumeDownloadService) {}

  @Get('download')
  @ApiOperation({
    summary: 'Short-lived link to download the active resume file',
    description:
      '{ url, expiresAt, fileName }: url is a presigned link valid for 5 minutes that downloads the file under its original name. Request a new one for every download.',
  })
  @ApiResponse({ status: 200, description: 'ResumeDownloadLink' })
  @ApiResponse({ status: 404, description: 'The user has no active resume' })
  downloadActiveResume(
    @Req() request: RequestWithUserContext,
  ): Promise<ResumeDownloadLink> {
    return this.resumeDownloadService.getActiveResumeDownload(
      request.userContext.userId,
    );
  }
}
