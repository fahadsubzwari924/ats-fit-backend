import { Injectable } from '@nestjs/common';
import {
  BadGatewayException,
  ConflictException,
  NotFoundException,
} from '../../../shared/exceptions/custom-http-exceptions';
import { ERROR_CODES } from '../../../shared/constants/error-codes';
import { ProfileQuestionResponseDto } from '../dtos/profile-question-response.dto';
import { ProfileQuestionsStatus } from '../enums/profile-questions-status.enum';
import {
  ProfileQuestionsRegenerateAllowance,
  ProfileQuestionsRegenerateResult,
  ProfileQuestionsStatusDetails,
} from '../interfaces/profile-questions-regeneration.interface';
import { ActiveProfileQuestionsService } from './active-profile-questions.service';
import { ProfileQuestionGenerationService } from './profile-question-generation.service';
import { ProfileQuestionsRegenerateLimitService } from './profile-questions-regenerate-limit.service';

/**
 * POST /resume-tailoring/profile-questions/regenerate (O7): makes the
 * questions again for the active resume when generation failed. Only then
 * (409 otherwise), no credit used, 3 per UTC day. Runs inline: one AI call
 * of a few seconds, and the screen is waiting for the questions anyway.
 */
@Injectable()
export class ProfileQuestionsRegenerationService {
  constructor(
    private readonly activeProfileQuestions: ActiveProfileQuestionsService,
    private readonly generation: ProfileQuestionGenerationService,
    private readonly limit: ProfileQuestionsRegenerateLimitService,
  ) {}

  async regenerate(userId: string): Promise<ProfileQuestionsRegenerateResult> {
    const extract = await this.activeProfileQuestions.findActiveExtract(userId);
    if (!extract) {
      throw new NotFoundException(
        'No resume uploaded yet',
        ERROR_CODES.RESUME_NOT_FOUND,
      );
    }
    if (extract.questionsStatus !== ProfileQuestionsStatus.FAILED) {
      throw this.notFailed(extract.questionsStatus);
    }

    const claim = await this.limit.claim(userId, extract.id);
    const outcome = await this.generation.generateForExtract(
      userId,
      extract.id,
      extract.structuredContent,
    );
    if (outcome.isSuperseded) {
      await this.limit.release(
        claim.auditId,
        ERROR_CODES.PROFILE_QUESTIONS_NOT_FAILED,
      );
      throw this.notFailed(null);
    }
    if (outcome.status === ProfileQuestionsStatus.FAILED) {
      throw new BadGatewayException<ProfileQuestionsRegenerateAllowance>(
        'We could not make your questions this time. Try again in a moment.',
        ERROR_CODES.QUESTION_GENERATION_FAILED,
        undefined,
        claim.regenerations,
      );
    }

    const questions = await this.activeProfileQuestions.findForExtract(
      userId,
      extract.id,
    );
    const experiences = extract.structuredContent?.experience ?? [];
    return {
      questionsStatus: outcome.status,
      questionsTotal: questions.length,
      questions: questions.map(
        (q) =>
          new ProfileQuestionResponseDto(
            q,
            experiences[q.workExperienceIndex] ?? null,
          ),
      ),
      regenerations: claim.regenerations,
    };
  }

  private notFailed(
    status: ProfileQuestionsStatus | null,
  ): ConflictException<ProfileQuestionsStatusDetails> {
    return new ConflictException(
      'Questions can only be made again after they failed.',
      ERROR_CODES.PROFILE_QUESTIONS_NOT_FAILED,
      undefined,
      { questionsStatus: status },
    );
  }
}
