import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { TailoringQuestion } from '../../../database/entities/tailoring-session.entity';
import { NotFoundException } from '../../../shared/exceptions/custom-http-exceptions';
import { ERROR_CODES } from '../../../shared/constants/error-codes';
import { AnswerProfileQuestionDto } from '../dtos/answer-profile-question.dto';
import { ProfileQuestionResponseDto } from '../dtos/profile-question-response.dto';
import { Experience } from '../interfaces/resume-extracted-keywords.interface';
import { ProfileQuestionAnswerResult } from '../interfaces/active-profile-questions.interface';
import { ActiveProfileQuestionsService } from './active-profile-questions.service';
import { ResumeProfileEnrichmentService } from './resume-profile-enrichment.service';
import { ResumeQueueService } from './resume-queue.service';

/**
 * Profile Q&A use cases ("Your numbers"), always scoped to the active resume.
 */
@Injectable()
export class ProfileQuestionsService {
  private readonly logger = new Logger(ProfileQuestionsService.name);

  constructor(
    @InjectRepository(TailoringQuestion)
    private readonly questionRepository: Repository<TailoringQuestion>,
    private readonly activeProfileQuestions: ActiveProfileQuestionsService,
    private readonly resumeProfileEnrichmentService: ResumeProfileEnrichmentService,
    private readonly resumeQueueService: ResumeQueueService,
  ) {}

  async listProfileQuestions(
    userId: string,
  ): Promise<ProfileQuestionResponseDto[]> {
    const { activeExtract, questions } =
      await this.activeProfileQuestions.findForActiveResume(userId);
    const experiences: Experience[] =
      activeExtract?.structuredContent?.experience ?? [];

    return questions.map(
      (q) =>
        new ProfileQuestionResponseDto(
          q,
          experiences[q.workExperienceIndex] ?? null,
        ),
    );
  }

  async answerQuestion(
    userId: string,
    dto: AnswerProfileQuestionDto,
  ): Promise<ProfileQuestionAnswerResult> {
    const question = await this.findActiveQuestion(userId, dto.questionId);
    this.applyResponse(question, dto.response);
    await this.questionRepository.save(question);

    await this.resumeProfileEnrichmentService.recalculateCompleteness(userId);

    const { questions } =
      await this.activeProfileQuestions.findForActiveResume(userId);
    const { questionsTotal, questionsAnswered, profileCompleteness } =
      this.activeProfileQuestions.summarizeCompletion(questions);

    if (questionsTotal > 0 && questionsAnswered === questionsTotal) {
      await this.requestEnrichment(userId);
    }

    return { saved: true, profileCompleteness, enrichedProfileId: null };
  }

  private async findActiveQuestion(
    userId: string,
    questionId: string,
  ): Promise<TailoringQuestion> {
    const activeExtract =
      await this.activeProfileQuestions.findActiveExtract(userId);
    const question = activeExtract
      ? await this.questionRepository.findOne({
          where: {
            id: questionId,
            userId,
            extractedResumeContentId: activeExtract.id,
            source: 'profile',
          },
        })
      : null;
    if (!question) {
      throw new NotFoundException(
        'Profile question not found',
        ERROR_CODES.PROFILE_QUESTION_NOT_FOUND,
      );
    }
    return question;
  }

  /** null = explicit skip: resolved, no text, excluded from enrichment facts. */
  private applyResponse(
    question: TailoringQuestion,
    response: string | null | undefined,
  ): void {
    if (response === null) {
      question.userResponse = null;
      question.isAnswered = true;
      return;
    }
    const trimmed = (response ?? '').trim();
    question.userResponse = trimmed.length > 0 ? trimmed : null;
    question.isAnswered = trimmed.length > 0;
  }

  private async requestEnrichment(userId: string): Promise<void> {
    try {
      await this.resumeQueueService.addProfileEnrichmentJob(userId);
      this.logger.log(
        `Requested profile enrichment for user ${userId} after last question answered`,
      );
    } catch (err) {
      this.logger.warn(
        `Failed to enqueue profile enrichment job for user ${userId}`,
        err,
      );
    }
  }
}
