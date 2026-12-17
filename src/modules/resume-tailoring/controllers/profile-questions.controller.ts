import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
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
import { SaveProfileAnswersDto } from '../dtos/save-profile-answers.dto';
import { ProfileQuestionsRegenerationService } from '../services/profile-questions-regeneration.service';
import {
  ProfileAnswersSaveResult,
  ProfileQuestionAnswerResult,
} from '../interfaces/active-profile-questions.interface';
import { ProfileQuestionsRegenerateResult } from '../interfaces/profile-questions-regeneration.interface';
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
    private readonly regenerationService: ProfileQuestionsRegenerationService,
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

  @Post('answers')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Save several profile answers at once (O6)',
    description:
      'One transaction; every questionId must belong to the active resume (404 lists unknown ids, nothing saved). Per answer: text = answered, skip: true (or response: null) = skipped (not an answer, stays on the to-do list), empty = cleared. One rewrite is queued when complete is true or every question is answered. Returns the counts, questionsStatus and all questions after the save.',
  })
  @ApiResponse({ status: 200, description: 'Answers saved' })
  @ApiResponse({ status: 404, description: 'Unknown question id(s)' })
  async saveAnswers(
    @Req() request: RequestWithUserContext,
    @Body() dto: SaveProfileAnswersDto,
  ): Promise<ProfileAnswersSaveResult> {
    const userId = request?.userContext?.userId;
    if (!userId) {
      throw new ForbiddenException(
        'Authentication required',
        ERROR_CODES.AUTH_REQUIRED,
      );
    }

    return this.profileQuestionsService.saveAnswers(userId, dto);
  }

  @Post('regenerate')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Make the questions again after generation failed (O7)',
    description:
      'Only when questionsStatus is failed (409 ERR_PROFILE_QUESTIONS_NOT_FAILED otherwise). No credit used. At most 3 per UTC day (429 with details {limit, remaining, resetsAt}). 502 ERR_QUESTION_GENERATION_FAILED when it fails again (counted).',
  })
  @ApiResponse({ status: 200, description: 'Questions made' })
  async regenerate(
    @Req() request: RequestWithUserContext,
  ): Promise<ProfileQuestionsRegenerateResult> {
    const userId = request?.userContext?.userId;
    if (!userId) {
      throw new ForbiddenException(
        'Authentication required',
        ERROR_CODES.AUTH_REQUIRED,
      );
    }

    return this.regenerationService.regenerate(userId);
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
      `Requested profile enrichment for user ${userId} via /complete`,
    );
    return { enrichedProfileId: null };
  }
}
