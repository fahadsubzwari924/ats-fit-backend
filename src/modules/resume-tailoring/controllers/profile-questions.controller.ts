import {
  Body,
  Controller,
  Get,
  Post,
  Req,
  UseGuards,
  Logger,
} from '@nestjs/common';
import {
  ApiTags,
  ApiBearerAuth,
  ApiOperation,
  ApiResponse,
} from '@nestjs/swagger';
import { JwtAuthGuard } from '../../auth/jwt.guard';
import { RequestWithUserContext } from '../../../shared/interfaces/request-user.interface';
import { AnswerProfileQuestionDto } from '../dtos/answer-profile-question.dto';
import { ProfileQuestionResponseDto } from '../dtos/profile-question-response.dto';
import { ResumeQueueService } from '../services/resume-queue.service';
import { ProfileQuestionsService } from '../services/profile-questions.service';
import { ProfileQuestionAnswerResult } from '../interfaces/active-profile-questions.interface';
import { ForbiddenException } from '../../../shared/exceptions/custom-http-exceptions';
import { ERROR_CODES } from '../../../shared/constants/error-codes';

@ApiTags('Resume Tailoring - Profile Questions (v4)')
@Controller('resume-tailoring/profile-questions')
@UseGuards(JwtAuthGuard)
@ApiBearerAuth()
export class ProfileQuestionsController {
  private readonly logger = new Logger(ProfileQuestionsController.name);

  constructor(
    private readonly profileQuestionsService: ProfileQuestionsService,
    private readonly resumeQueueService: ResumeQueueService,
  ) {}

  @Get()
  @ApiOperation({
    summary: 'Get all profile questions',
    description:
      'Returns the profile-level questions of the active resume with current answer state',
  })
  @ApiResponse({ status: 200, description: 'Profile questions list' })
  async getProfileQuestions(
    @Req() request: RequestWithUserContext,
  ): Promise<ProfileQuestionResponseDto[]> {
    const userId = request?.userContext?.userId;
    if (!userId) {
      throw new ForbiddenException(
        'Authentication required',
        ERROR_CODES.AUTH_REQUIRED,
      );
    }

    return this.profileQuestionsService.listProfileQuestions(userId);
  }

  @Post('answer')
  @ApiOperation({
    summary: 'Save single profile question answer',
    description:
      'Saves one answer (auto-save on blur). Recalculates completeness; triggers enrichment when all questions are answered.',
  })
  @ApiResponse({ status: 200, description: 'Answer saved' })
  async answerQuestion(
    @Req() request: RequestWithUserContext,
    @Body() dto: AnswerProfileQuestionDto,
  ): Promise<ProfileQuestionAnswerResult> {
    const userId = request?.userContext?.userId;
    if (!userId) {
      throw new ForbiddenException(
        'Authentication required',
        ERROR_CODES.AUTH_REQUIRED,
      );
    }

    return this.profileQuestionsService.answerQuestion(userId, dto);
  }

  @Post('complete')
  @ApiOperation({
    summary: 'Mark profile Q&A complete and trigger background enrichment',
    description:
      'User explicitly signals done. Enqueues profile enrichment as a background job. The client should poll GET /users/resume-profile-status until enrichedProfileId is present.',
  })
  @ApiResponse({ status: 200, description: 'Enrichment enqueued' })
  async complete(
    @Req() request: RequestWithUserContext,
  ): Promise<{ enrichedProfileId: string | null }> {
    const userId = request?.userContext?.userId;
    if (!userId) {
      throw new ForbiddenException(
        'Authentication required',
        ERROR_CODES.AUTH_REQUIRED,
      );
    }

    await this.resumeQueueService.addProfileEnrichmentJob(userId);
    this.logger.log(
      `Enqueued profile enrichment job for user ${userId} via /complete`,
    );
    return { enrichedProfileId: null };
  }
}
