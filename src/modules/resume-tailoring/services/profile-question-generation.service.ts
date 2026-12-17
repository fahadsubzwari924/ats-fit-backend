import { aiModel } from '../../../shared/constants/ai-models.constants';
import { Injectable, Logger } from '@nestjs/common';
import { PromptService } from '../../../shared/services/prompt.service';
import { OpenAIService } from '../../../shared/modules/external/services/open_ai.service';
import { Experience } from '../interfaces/resume-extracted-keywords.interface';
import { BulletContext } from '../interfaces/bullet-context.interface';
import {
  AIQuestionFromLLM,
  ProfileQuestionGenerationOutcome,
  ResolvedProfileQuestion,
} from '../interfaces/profile-question.interface';
import { ProfileQuestionsStatus } from '../enums/profile-questions-status.enum';
import { ExtractProfileQuestionsRepository } from '../repositories/extract-profile-questions.repository';
import { ProfileQuestionSelectionService } from './profile-question-selection.service';
import {
  MAX_EXAMPLE_ANSWER_LENGTH,
  MAX_QUESTIONS_TOTAL,
  TEMP_PROFILE_QUESTIONS,
  MAX_TOKENS_PROFILE_QUESTIONS,
} from '../../../shared/constants/resume-tailoring.constants';
import { PROFILE_QUESTION_GEN_PROMPT_VERSION } from '../../../shared/constants/prompt-versions.constants';
import { ProfileQuestionJsonSchema } from '../types/profile-question.json-schema';

/** Trimmed sample answer, cut to the placeholder length; null when empty. */
const toExampleAnswer = (text: string | undefined): string | null => {
  const trimmed = (text ?? '').trim();
  return trimmed ? trimmed.slice(0, MAX_EXAMPLE_ANSWER_LENGTH) : null;
};

/**
 * Profile Question Generation Service
 *
 * Single responsibility: generate profile-level questions via AI and persist
 * them as TailoringQuestion rows (source=profile). Used by the resume extraction
 * pipeline after structured content is available.
 *
 * IMPORTANT: workExperienceIndex and bulletPointIndex are sourced exclusively
 * from the deterministic BulletContext built by ProfileQuestionSelectionService,
 * NOT from the LLM response. The LLM is only responsible for generating question
 * text and category. This prevents index mis-mapping when the LLM re-bases
 * non-contiguous experience indices (e.g. mapping Experience 1 → 0).
 */
@Injectable()
export class ProfileQuestionGenerationService {
  private readonly logger = new Logger(ProfileQuestionGenerationService.name);

  constructor(
    private readonly questionStore: ExtractProfileQuestionsRepository,
    private readonly profileQuestionSelectionService: ProfileQuestionSelectionService,
    private readonly promptService: PromptService,
    private readonly openAIService: OpenAIService,
  ) {}

  /**
   * Generates the questions of one read and records the outcome on the
   * extract (O7): `none_needed` when no bullet is worth a question, `failed`
   * when the AI call fails or returns nothing usable, `ok` once saved.
   * Never throws; nothing is written when the extract is no longer active.
   */
  async generateForExtract(
    userId: string,
    extractedResumeContentId: string,
    structuredContent: { experience?: Experience[] },
  ): Promise<ProfileQuestionGenerationOutcome> {
    const bulletContexts =
      this.profileQuestionSelectionService.selectBulletContextsForQuestions(
        structuredContent?.experience ?? [],
      );
    if (bulletContexts.length === 0) {
      return this.questionStore.saveOutcome(
        userId,
        extractedResumeContentId,
        ProfileQuestionsStatus.NONE_NEEDED,
        [],
      );
    }

    const questions = await this.generateQuestions(
      bulletContexts,
      extractedResumeContentId,
    );
    const outcome = await this.questionStore.saveOutcome(
      userId,
      extractedResumeContentId,
      questions.length > 0
        ? ProfileQuestionsStatus.OK
        : ProfileQuestionsStatus.FAILED,
      questions,
    );
    this.logger.log(
      `Profile questions of extract ${extractedResumeContentId}: ${outcome.status}, ${outcome.questionsTotal} saved${outcome.isSuperseded ? ' (superseded, nothing written)' : ''}`,
    );
    return outcome;
  }

  /** Relevance-weighted bullets, then the AI's text; [] when the call fails. */
  private async generateQuestions(
    bulletContexts: BulletContext[],
    extractId: string,
  ): Promise<ResolvedProfileQuestion[]> {
    try {
      const aiQuestions = await this.generateQuestionsWithAI(bulletContexts);
      return this.mergeAIQuestionsWithBulletContexts(
        aiQuestions,
        bulletContexts,
      ).slice(0, MAX_QUESTIONS_TOTAL);
    } catch (error) {
      this.logger.error(
        `Question generation failed for extract ${extractId}: ${error instanceof Error ? error.message : 'Unknown error'}`,
      );
      return [];
    }
  }

  /**
   * Merge LLM-generated question text/category with the authoritative indices
   * from BulletContext. The LLM is prompted to return questions in the same
   * order as the numbered bullets, so we pair by position (index).
   *
   * If the LLM returns fewer questions than bullet contexts, only the returned
   * ones are included. If it returns more, extras are discarded.
   */
  private mergeAIQuestionsWithBulletContexts(
    aiQuestions: AIQuestionFromLLM[],
    bulletContexts: BulletContext[],
  ): ResolvedProfileQuestion[] {
    const count = Math.min(aiQuestions.length, bulletContexts.length);
    const result: ResolvedProfileQuestion[] = [];

    for (let i = 0; i < count; i++) {
      const ctx = bulletContexts[i];
      const q = aiQuestions[i];
      result.push({
        workExperienceIndex: ctx.workExperienceIndex,
        bulletPointIndex: ctx.bulletPointIndex,
        originalBulletPoint: ctx.originalBulletPoint,
        questionText: q.questionText,
        questionCategory: q.questionCategory,
        exampleAnswer: toExampleAnswer(q.exampleAnswer),
      });
    }

    return result;
  }

  private async generateQuestionsWithAI(
    bulletContexts: BulletContext[],
  ): Promise<AIQuestionFromLLM[]> {
    const prompt =
      this.promptService.getProfileQuestionGenerationPrompt(bulletContexts);

    const response = await this.openAIService.chatCompletion({
      model: aiModel('OPENAI_PROFILE_QUESTIONS_MODEL'),
      messages: [{ role: 'user', content: prompt }],
      response_format: {
        type: 'json_schema',
        json_schema: {
          name: 'profile_questions',
          strict: true,
          schema: ProfileQuestionJsonSchema,
        },
      },
      temperature: TEMP_PROFILE_QUESTIONS,
      max_tokens: MAX_TOKENS_PROFILE_QUESTIONS,
      promptId: 'profile-questions',
      promptVersion: PROFILE_QUESTION_GEN_PROMPT_VERSION,
    });

    const content = response.choices?.[0]?.message?.content;
    if (!content) return [];

    return this.parseQuestionsResponse(content);
  }

  private parseQuestionsResponse(content: string): AIQuestionFromLLM[] {
    try {
      const parsed = JSON.parse(content) as { questions?: AIQuestionFromLLM[] };
      return parsed.questions ?? [];
    } catch {
      this.logger.warn('Profile question generation returned invalid JSON');
      return [];
    }
  }
}
