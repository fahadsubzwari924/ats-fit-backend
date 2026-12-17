import {
  Controller,
  Get,
  Headers,
  Param,
  ParseUUIDPipe,
  Post,
  Req,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import {
  ApiBearerAuth,
  ApiConsumes,
  ApiOperation,
  ApiParam,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';
import { JwtAuthGuard } from '../../auth/jwt.guard';
import { FileValidationPipe } from '../../../shared/pipes/file-validation.pipe';
import { RequestWithUserContext } from '../../../shared/interfaces/request-user.interface';
import { BadRequestException } from '../../../shared/exceptions/custom-http-exceptions';
import { ERROR_CODES } from '../../../shared/constants/error-codes';
import { RESUME_REPLACEMENT } from '../../../shared/constants/resume-replacement.constants';
import { OnboardingResumeService } from '../services/onboarding-resume.service';
import { ResumeReadingRetryService } from '../services/resume-reading-retry.service';
import { ActiveResumePaperService } from '../services/active-resume-paper.service';
import type {
  OnboardingResumeResult,
  ResumeReadingRetryResult,
} from '../interfaces/onboarding-resume.interface';
import type { ActiveResumePaperResponse } from '../interfaces/resume-paper.interface';

/** Reading the user's resume: onboarding file choice, retry, the paper. */
@ApiTags('Users')
@Controller('users')
@UseGuards(JwtAuthGuard)
@ApiBearerAuth()
export class ResumeReadingController {
  constructor(
    private readonly onboardingResumeService: OnboardingResumeService,
    private readonly retryService: ResumeReadingRetryService,
    private readonly paperService: ActiveResumePaperService,
  ) {}

  @Post('onboarding/resume')
  @UseInterceptors(FileInterceptor('resumeFile'))
  @ApiConsumes('multipart/form-data')
  @ApiOperation({
    summary: 'Upload or change the resume during onboarding',
    description:
      'Only while onboarding is not completed. Removes the previous upload (file, read, questions, enriched profile) and queues the new file. Uses no replace quota. At most 3 changes (the first upload is free); send an Idempotency-Key to make a retry safe.',
  })
  @ApiResponse({ status: 201, description: 'OnboardingResumeResult' })
  @ApiResponse({ status: 409, description: 'ONBOARDING_ALREADY_COMPLETED' })
  @ApiResponse({
    status: 429,
    description: 'ONBOARDING_RESUME_CHANGE_LIMIT_REACHED',
  })
  uploadOnboardingResume(
    @UploadedFile(FileValidationPipe)
    resumeFile: Express.Multer.File | undefined,
    @Req() request: RequestWithUserContext,
    @Headers(RESUME_REPLACEMENT.IDEMPOTENCY_HEADER) idempotencyKey?: string,
  ): Promise<OnboardingResumeResult> {
    if (!resumeFile) {
      throw new BadRequestException(
        'Resume file is required for upload',
        ERROR_CODES.RESUME_FILE_REQUIRED,
      );
    }
    return this.onboardingResumeService.uploadDuringOnboarding({
      userId: request.userContext.userId,
      file: resumeFile,
      idempotencyKey: idempotencyKey?.trim() || undefined,
    });
  }

  @Post('processed-resumes/:extractId/retry')
  @ApiOperation({
    summary: 'Read a resume again after its read failed for good',
    description:
      'Only the active resume of the signed-in user, and only when its read failed (isFinalFailure).',
  })
  @ApiParam({ name: 'extractId', description: 'extractId of the resume' })
  @ApiResponse({ status: 201, description: '{ extractId, status: queued }' })
  @ApiResponse({ status: 404, description: 'Not this user, or not active' })
  @ApiResponse({ status: 409, description: 'RESUME_READING_NOT_FAILED' })
  retryFailedRead(
    @Param('extractId', ParseUUIDPipe) extractId: string,
    @Req() request: RequestWithUserContext,
  ): Promise<ResumeReadingRetryResult> {
    return this.retryService.retryFailedRead(
      request.userContext.userId,
      extractId,
    );
  }

  @Get('resume')
  @ApiOperation({
    summary: 'The active resume as the paper shows it',
    description:
      'While reading or after a failed read: { file, stage, failureReason } only. Once stage is done: contact, summary, experience with indexed bullets (questionId, answered, answerText, enrichedText), skills, education, certifications, question counts and enrichment status. No side effects; no storage URL or raw text.',
  })
  @ApiResponse({ status: 200, description: 'ActiveResumePaperResponse' })
  @ApiResponse({ status: 404, description: 'No resume uploaded yet' })
  getActiveResume(
    @Req() request: RequestWithUserContext,
  ): Promise<ActiveResumePaperResponse> {
    return this.paperService.getActiveResumePaper(request.userContext.userId);
  }
}
