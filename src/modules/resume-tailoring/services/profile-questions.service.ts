import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, Repository } from 'typeorm';
import { TailoringQuestion } from '../../../database/entities/tailoring-session.entity';
import { ExtractedResumeContent } from '../../../database/entities/extracted-resume-content.entity';
import { NotFoundException } from '../../../shared/exceptions/custom-http-exceptions';
import { ERROR_CODES } from '../../../shared/constants/error-codes';
import { AnswerProfileQuestionDto } from '../dtos/answer-profile-question.dto';
import { SaveProfileAnswersDto } from '../dtos/save-profile-answers.dto';
import { ProfileQuestionResponseDto } from '../dtos/profile-question-response.dto';
import { Experience } from '../interfaces/resume-extracted-keywords.interface';
import {
  ProfileAnswersSaveResult,
  ProfileQuestionAnswerResult,
  SavedAnswersState,
} from '../interfaces/active-profile-questions.interface';
import { applyProfileAnswer } from '../utils/profile-answer.util';
import { ActiveProfileQuestionsService } from './active-profile-questions.service';
import { ResumeProfileEnrichmentService } from './resume-profile-enrichment.service';
import { ResumeQueueService } from './resume-queue.service';

/**
 * Profile Q&A use cases ("Your numbers"), always scoped to the active resume.
 * A skip is not an answer (O7): skipped questions stay on the to-do list and
 * never start the rewrite on their own.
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
    return this.toResponses(activeExtract, questions);
  }

  async answerQuestion(
    userId: string,
    dto: AnswerProfileQuestionDto,
  ): Promise<ProfileQuestionAnswerResult> {
    const question = await this.findActiveQuestion(userId, dto.questionId);
    applyProfileAnswer(question, dto.response);
    await this.questionRepository.save(question);

    const { completion } = await this.afterAnswersSaved(userId, false);
    return {
      saved: true,
      profileCompleteness: completion.profileCompleteness,
      enrichedProfileId: null,
    };
  }

  /**
   * O6: several answers in one transaction. Every question must belong to
   * the user's active resume, or nothing is saved (404 with the unknown ids).
   * One rewrite is queued when `complete` is set or every question is now
   * answered.
   */
  async saveAnswers(
    userId: string,
    dto: SaveProfileAnswersDto,
  ): Promise<ProfileAnswersSaveResult> {
    const activeExtract =
      await this.activeProfileQuestions.findActiveExtract(userId);
    const questionIds = dto.answers.map((answer) => answer.questionId);
    await this.questionRepository.manager.transaction(async (manager) => {
      const questions = activeExtract
        ? await manager.find(TailoringQuestion, {
            where: {
              id: In(questionIds),
              userId,
              extractedResumeContentId: activeExtract.id,
              source: 'profile',
            },
            lock: { mode: 'pessimistic_write' },
          })
        : [];
      const byId = new Map(questions.map((q) => [q.id, q]));
      const unknownIds = questionIds.filter((id) => !byId.has(id));
      if (unknownIds.length > 0) {
        throw new NotFoundException(
          'Profile question not found',
          ERROR_CODES.PROFILE_QUESTION_NOT_FOUND,
          undefined,
          { questionIds: unknownIds },
        );
      }
      for (const answer of dto.answers) {
        applyProfileAnswer(
          byId.get(answer.questionId),
          answer.response,
          answer.skip,
        );
      }
      await manager.save(TailoringQuestion, questions);
    });

    const { completion, questions, enrichmentRequested } =
      await this.afterAnswersSaved(userId, dto.complete === true);
    return {
      saved: dto.answers.length,
      ...completion,
      questionsStatus: activeExtract?.questionsStatus ?? null,
      enrichmentRequested,
      questions: this.toResponses(activeExtract, questions),
    };
  }

  /** Updates counts; queues the rewrite when asked or all are answered. */
  private async afterAnswersSaved(
    userId: string,
    isComplete: boolean,
  ): Promise<SavedAnswersState> {
    await this.resumeProfileEnrichmentService.recalculateCompleteness(userId);
    const { questions } =
      await this.activeProfileQuestions.findForActiveResume(userId);
    const completion =
      this.activeProfileQuestions.summarizeCompletion(questions);
    const allAnswered =
      completion.questionsTotal > 0 &&
      completion.questionsAnswered === completion.questionsTotal;
    const enrichmentRequested =
      isComplete || allAnswered ? await this.requestEnrichment(userId) : false;
    return { completion, questions, enrichmentRequested };
  }

  private toResponses(
    activeExtract: ExtractedResumeContent | null,
    questions: TailoringQuestion[],
  ): ProfileQuestionResponseDto[] {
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

  /** True when a rewrite is queued or already pending. */
  private async requestEnrichment(userId: string): Promise<boolean> {
    try {
      await this.resumeQueueService.addProfileEnrichmentJob(userId);
      this.logger.log(`Requested profile enrichment for user ${userId}`);
      return true;
    } catch (err) {
      this.logger.warn(
        `Failed to enqueue profile enrichment job for user ${userId}`,
        err,
      );
      return false;
    }
  }
}
