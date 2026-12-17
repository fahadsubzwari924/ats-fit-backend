import { AI_MODEL_DEFAULTS } from '../../../shared/constants/ai-models.constants';
import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { EnrichedResumeProfile } from '../../../database/entities/enriched-resume-profile.entity';
import {
  TailoringQuestion,
  TailoringQuestionSource,
} from '../../../database/entities/tailoring-session.entity';
import { ExtractedResumeContent } from '../../../database/entities/extracted-resume-content.entity';
import { ClaudeService } from '../../../shared/modules/external/services/claude.service';
import { PromptService } from '../../../shared/services/prompt.service';
import { AIErrorUtil } from '../../../shared/utils/ai-error.util';
import {
  NotFoundException,
  InternalServerErrorException,
  ForbiddenException,
} from '../../../shared/exceptions/custom-http-exceptions';
import { ERROR_CODES } from '../../../shared/constants/error-codes';
import {
  TEMP_PROFILE_ENRICHMENT,
  MAX_TOKENS_PROFILE_ENRICHMENT,
} from '../../../shared/constants/resume-tailoring.constants';
import { PROFILE_ENRICHMENT_PROMPT_VERSION } from '../../../shared/constants/prompt-versions.constants';
import { RETURN_REWRITTEN_BULLETS_TOOL } from '../types/claude-tools';
import { get } from 'lodash';
import { ClaudeResponse } from '../../../shared/modules/external/interfaces';
import { TailoredContent } from '../interfaces/resume-extracted-keywords.interface';
import {
  EnrichedProfileFields,
  ResumeProfileStatusResponse,
  ProcessingStatus,
  TailoringMode,
} from '../interfaces/resume-profile-enrichment.interface';

import {
  VerifiedFact,
  TailoringModeResult,
} from '../interfaces/user-context.interface';
import { QueueMessageStatus } from '../../../shared/enums/queue-message.enum';
import { ActiveProfileQuestionsService } from './active-profile-questions.service';
import {
  listExperienceBullets,
  replaceExperienceBullet,
} from '../utils/experience-bullets.util';
import { rewriteKeepsToKnownNumbers } from '../utils/rewrite-number-check.util';
import {
  NO_READING_PROGRESS,
  toResumeReadingProgress,
} from '../mappers/resume-reading-progress.mapper';

interface DeltaBullet {
  index: number;
  bullet: string;
}

interface QnRItem {
  workExperienceIndex: number;
  bulletPointIndex: number;
  originalBulletPoint: string;
  questionText: string;
  userResponse: string;
}

/**
 * Resume Profile Enrichment Service
 *
 * Merges answered profile-level TailoringQuestion responses with original
 * structuredContent into an EnrichedResumeProfile via Claude. Used as the
 * base content for all future resume tailoring.
 */
@Injectable()
export class ResumeProfileEnrichmentService {
  private readonly logger = new Logger(ResumeProfileEnrichmentService.name);
  private readonly enrichmentModel: string;

  constructor(
    @InjectRepository(EnrichedResumeProfile)
    private readonly enrichedProfileRepository: Repository<EnrichedResumeProfile>,
    @InjectRepository(TailoringQuestion)
    private readonly questionRepository: Repository<TailoringQuestion>,
    @InjectRepository(ExtractedResumeContent)
    private readonly extractedResumeRepository: Repository<ExtractedResumeContent>,
    private readonly claudeService: ClaudeService,
    private readonly promptService: PromptService,
    private readonly configService: ConfigService,
    private readonly activeProfileQuestions: ActiveProfileQuestionsService,
  ) {
    this.enrichmentModel = this.configService.get<string>(
      'CLAUDE_ENRICHMENT_MODEL',
      AI_MODEL_DEFAULTS.CLAUDE_ENRICHMENT_MODEL,
    );
  }

  /**
   * Merge answered profile questions into structured content and save/update EnrichedResumeProfile.
   *
   * Uses a delta approach: Claude only rewrites the specific bullets that have user answers
   * (low input/output tokens, runs on Haiku 3.5). The merge into the full resume structure
   * is handled here in TypeScript, following Single Responsibility Principle.
   */
  async enrichProfile(userId: string): Promise<EnrichedResumeProfile | null> {
    const { activeExtract: extracted, questions: profileQuestions } =
      await this.activeProfileQuestions.findForActiveResume(userId);
    if (profileQuestions.length === 0) {
      throw new NotFoundException(
        'No profile questions found for the active resume',
        ERROR_CODES.PROFILE_ENRICHMENT_NOT_FOUND,
      );
    }
    const extractedResumeContentId = extracted.id;

    const originalContent = extracted.structuredContent;

    // Only questions with non-empty text responses contribute to enrichment.
    // Skipped questions (isSkipped, no text) are excluded.
    const questionsAndResponses: QnRItem[] = profileQuestions
      .filter((q) => q.isAnswered && q.userResponse?.trim())
      .map((q) => ({
        workExperienceIndex: q.workExperienceIndex,
        bulletPointIndex: q.bulletPointIndex,
        originalBulletPoint: q.originalBulletPoint,
        questionText: q.questionText,
        userResponse: (q.userResponse ?? '').trim(),
      }));

    let enrichedContent: TailoredContent;

    if (questionsAndResponses.length === 0) {
      // All questions were skipped — use original content as-is, no AI call needed.
      enrichedContent = originalContent;
      this.logger.log(
        `No answered questions with responses for user ${userId}; using original content`,
      );
    } else {
      const { system, user } =
        this.promptService.getProfileEnrichmentPromptParts(
          questionsAndResponses,
        );

      try {
        const response = await this.claudeService.chatCompletion({
          model: this.enrichmentModel,
          max_tokens: MAX_TOKENS_PROFILE_ENRICHMENT,
          temperature: TEMP_PROFILE_ENRICHMENT,
          system: [
            {
              type: 'text',
              text: system,
              cache_control: { type: 'ephemeral' },
            },
          ],
          messages: [{ role: 'user', content: user }],
          promptId: 'profile-enrichment',
          promptVersion: PROFILE_ENRICHMENT_PROMPT_VERSION,
          tools: [RETURN_REWRITTEN_BULLETS_TOOL],
          tool_choice: { type: 'tool', name: 'return_rewritten_bullets' },
        });
        const rewrittenBullets = this.parseDeltaEnrichmentResponse(response);
        enrichedContent = this.mergeEnrichedBullets(
          originalContent,
          rewrittenBullets,
          questionsAndResponses,
        );
      } catch (error) {
        if (AIErrorUtil.isClaudeOverloadError(error)) {
          this.logger.warn('Claude overload during profile enrichment', error);
        }
        throw new InternalServerErrorException(
          'Profile enrichment failed',
          ERROR_CODES.PROFILE_ENRICHMENT_FAILED,
        );
      }
    }

    const {
      questionsTotal: totalCount,
      questionsAnswered: answeredCount,
      profileCompleteness,
    } = this.activeProfileQuestions.summarizeCompletion(profileQuestions);

    return this.saveForActiveExtract(userId, extractedResumeContentId, {
      enrichedContent,
      originalContent,
      profileCompleteness,
      questionsTotal: totalCount,
      questionsAnswered: answeredCount,
    });
  }

  /**
   * Saves the enriched profile only while its extract is still the active
   * one (R3). The extract row is locked, so a replace or onboarding file
   * change that happened during the AI call leaves nothing written (null).
   */
  private saveForActiveExtract(
    userId: string,
    extractedResumeContentId: string,
    enrichment: EnrichedProfileFields,
  ): Promise<EnrichedResumeProfile | null> {
    return this.enrichedProfileRepository.manager.transaction(
      async (manager) => {
        const activeExtract = await manager.findOne(ExtractedResumeContent, {
          select: ['id'],
          where: { id: extractedResumeContentId, userId, isActive: true },
          lock: { mode: 'pessimistic_read' },
        });
        if (!activeExtract) {
          this.logger.log(
            `Extract ${extractedResumeContentId} is no longer active; enrichment not saved`,
          );
          return null;
        }

        const existing = await manager.findOne(EnrichedResumeProfile, {
          where: { userId, extractedResumeContentId },
        });
        const profile =
          existing ??
          manager.create(EnrichedResumeProfile, {
            userId,
            extractedResumeContentId,
            version: 0,
          });
        Object.assign(profile, enrichment, {
          version: profile.version + 1,
          lastEnrichedAt: new Date(),
        });
        const saved = await manager.save(EnrichedResumeProfile, profile);
        this.logger.log(
          `Saved EnrichedResumeProfile ${saved.id} v${saved.version} for user ${userId}`,
        );
        return saved;
      },
    );
  }

  /**
   * Parses the delta enrichment response from Claude.
   * Expects: { "rewrittenBullets": [{ "index": 1, "bullet": "..." }] }
   */
  private parseDeltaEnrichmentResponse(
    response: ClaudeResponse,
  ): DeltaBullet[] {
    const raw = String(get(response, 'choices[0].message.content', ''));

    if (!raw) {
      this.logger.error('Empty AI response for profile enrichment', {
        rawLength: 0,
      });
      throw new InternalServerErrorException(
        'Empty AI response',
        ERROR_CODES.PROFILE_ENRICHMENT_FAILED,
      );
    }

    try {
      const parsed = JSON.parse(raw) as Record<string, unknown>;
      if (
        !Array.isArray(parsed.rewrittenBullets) ||
        parsed.rewrittenBullets.length === 0
      ) {
        throw new InternalServerErrorException(
          'Invalid enrichment delta response structure',
          ERROR_CODES.INVALID_AI_RESPONSE_STRUCTURE,
        );
      }
      return parsed.rewrittenBullets as DeltaBullet[];
    } catch (error) {
      if (error instanceof InternalServerErrorException) {
        throw error;
      }
      this.logger.error('Failed to parse profile enrichment delta response', {
        contentPreview: raw.substring(0, 500),
        error: error instanceof Error ? error.message : String(error),
      });
      throw new InternalServerErrorException(
        'Failed to parse profile enrichment response',
        ERROR_CODES.AI_RESPONSE_PARSING_FAILED,
      );
    }
  }

  /**
   * Merges rewritten bullets into the original structured content.
   * Claude handles language; this method handles data structure (SRP).
   *
   * Each rewrite is paired with its question by the 1-based `index` Claude
   * returns. The question's bulletPointIndex points into the de-duplicated
   * responsibilities + achievements list (same order as question selection),
   * so the bullet is replaced wherever it appears. A rewrite with a number
   * found in neither the original bullet nor the answer is dropped, so the
   * bullet keeps its original text (the UI shows original + answer).
   */
  private mergeEnrichedBullets(
    originalContent: TailoredContent,
    rewrittenBullets: DeltaBullet[],
    questionsAndResponses: QnRItem[],
  ): TailoredContent {
    const merged: TailoredContent = structuredClone(originalContent);

    for (const rewritten of rewrittenBullets) {
      const qr = Number.isInteger(rewritten?.index)
        ? questionsAndResponses[rewritten.index - 1]
        : undefined;
      if (!qr || !rewritten.bullet?.trim()) {
        this.logger.warn(
          `Skipping enrichment rewrite with unknown index ${rewritten?.index}`,
        );
        continue;
      }

      const originalExp = originalContent.experience?.[qr.workExperienceIndex];
      const mergedExp = merged.experience?.[qr.workExperienceIndex];
      if (!originalExp || !mergedExp) continue;

      const originalBullet =
        listExperienceBullets(originalExp)[qr.bulletPointIndex];
      if (originalBullet === undefined) continue;

      if (
        !rewriteKeepsToKnownNumbers(rewritten.bullet, [
          originalBullet,
          qr.userResponse,
        ])
      ) {
        this.logger.warn(
          `Keeping the original bullet: rewrite ${rewritten.index} has a number not in the bullet or the answer`,
        );
        continue;
      }

      replaceExperienceBullet(mergedExp, originalBullet, rewritten.bullet);
    }

    return merged;
  }

  /**
   * Enriched profile of the user's active resume (null when none yet).
   */
  async getProfileForUser(
    userId: string,
  ): Promise<EnrichedResumeProfile | null> {
    if (!userId) return null;
    const activeExtract =
      await this.activeProfileQuestions.findActiveExtract(userId);
    if (!activeExtract) return null;
    return this.getProfile(userId, activeExtract.id);
  }

  /**
   * Get enriched profile for user and extracted content.
   */
  async getProfile(
    userId: string,
    extractedResumeContentId: string,
  ): Promise<EnrichedResumeProfile | null> {
    if (!userId || !extractedResumeContentId) return null;
    return this.enrichedProfileRepository.findOne({
      where: { userId, extractedResumeContentId },
    });
  }

  /**
   * Answered profile questions with non-empty responses for the given resume.
   * Used as source-of-truth facts during precision resume optimization.
   */
  async getAnsweredProfileFacts(
    userId: string,
    extractedResumeContentId: string,
  ): Promise<VerifiedFact[]> {
    if (!userId || !extractedResumeContentId) return [];

    const rows = await this.questionRepository.find({
      where: {
        userId,
        extractedResumeContentId,
        source: 'profile' as TailoringQuestionSource,
        isAnswered: true,
      },
      order: { orderIndex: 'ASC' },
    });

    return rows
      .filter((q) => (q.userResponse ?? '').trim().length > 0)
      .map((q) => ({
        originalBulletPoint: q.originalBulletPoint ?? '',
        userResponse: (q.userResponse ?? '').trim(),
      }));
  }

  /**
   * Profile Q&A facts and tailoring mode for a specific extracted resume (not global user scope).
   * Drives ResumeContentProcessorService so partial answers always reach the optimizer.
   */
  async resolveTailoringContextForResume(
    userId: string,
    extractedResumeContentId: string,
  ): Promise<{
    verifiedFacts: VerifiedFact[];
    tailoringMode: TailoringModeResult;
  }> {
    if (!userId || !extractedResumeContentId) {
      return { verifiedFacts: [], tailoringMode: 'standard' };
    }

    const verifiedFacts = await this.getAnsweredProfileFacts(
      userId,
      extractedResumeContentId,
    );

    const profileQuestions = await this.questionRepository.find({
      where: {
        userId,
        extractedResumeContentId,
        source: 'profile' as TailoringQuestionSource,
      },
    });

    const questionsTotal = profileQuestions.length;
    const questionsAnswered = profileQuestions.filter(
      (q) => q.isAnswered,
    ).length;
    const profileCompleteness =
      questionsTotal > 0 ? questionsAnswered / questionsTotal : 1.0;

    let tailoringMode: TailoringModeResult = 'standard';
    if (questionsTotal === 0) {
      tailoringMode = 'standard';
    } else if (profileCompleteness >= 1.0) {
      tailoringMode = 'precision';
    } else if (questionsAnswered > 0) {
      tailoringMode = 'enhanced';
    }

    return { verifiedFacts, tailoringMode };
  }

  /**
   * Get resume profile status for polling after upload (tailoring mode, completeness, etc.).
   */
  async getResumeProfileStatus(
    userId: string,
  ): Promise<ResumeProfileStatusResponse> {
    if (!userId) {
      throw new ForbiddenException(
        'Authentication required',
        ERROR_CODES.AUTH_REQUIRED,
      );
    }
    const latestExtracted = await this.extractedResumeRepository.findOne({
      where: { userId, isActive: true },
      relations: ['queueMessage'],
      order: { createdAt: 'DESC' },
    });

    if (!latestExtracted) {
      return {
        ...NO_READING_PROGRESS,
        hasResume: false,
        processingStatus: 'none',
        questionsTotal: 0,
        questionsAnswered: 0,
        questionsSkipped: 0,
        questionsStatus: null,
        profileCompleteness: 0,
        enrichedProfileId: null,
        tailoringMode: 'none',
      };
    }

    const queueStatus = latestExtracted.queueMessage?.status;
    const processingStatus = this.mapQueueStatusToProcessingStatus(queueStatus);

    const profileQuestions = await this.activeProfileQuestions.findForExtract(
      userId,
      latestExtracted.id,
    );
    const {
      questionsTotal,
      questionsAnswered,
      questionsSkipped,
      profileCompleteness,
    } = this.activeProfileQuestions.summarizeCompletion(profileQuestions);

    const enriched = await this.getProfile(userId, latestExtracted.id);
    const enrichedProfileId = enriched?.id ?? null;

    let tailoringMode: TailoringMode = 'standard';
    if (questionsTotal === 0) {
      tailoringMode = 'standard';
    } else if (profileCompleteness >= 1.0) {
      tailoringMode = 'precision';
    } else if (questionsAnswered > 0) {
      tailoringMode = 'enhanced';
    }

    return {
      ...toResumeReadingProgress(
        latestExtracted.id,
        latestExtracted.queueMessage,
      ),
      hasResume: true,
      processingStatus,
      questionsTotal,
      questionsAnswered,
      questionsSkipped,
      questionsStatus: latestExtracted.questionsStatus ?? null,
      profileCompleteness,
      enrichedProfileId,
      tailoringMode,
    };
  }

  private mapQueueStatusToProcessingStatus(
    status?: QueueMessageStatus,
  ): ProcessingStatus {
    switch (status) {
      case QueueMessageStatus.QUEUED:
        return 'queued';
      case QueueMessageStatus.PROCESSING:
        return 'processing';
      case QueueMessageStatus.COMPLETED:
        return 'completed';
      case QueueMessageStatus.FAILED:
        return 'failed';
      default:
        return 'none';
    }
  }

  /**
   * Recalculate and persist profile completeness from current profile question counts.
   */
  async recalculateCompleteness(userId: string): Promise<void> {
    if (!userId) return;
    const { activeExtract, questions } =
      await this.activeProfileQuestions.findForActiveResume(userId);
    if (!activeExtract || questions.length === 0) return;

    const { questionsTotal, questionsAnswered, profileCompleteness } =
      this.activeProfileQuestions.summarizeCompletion(questions);

    const existing = await this.getProfile(userId, activeExtract.id);
    if (existing) {
      existing.profileCompleteness = profileCompleteness;
      existing.questionsTotal = questionsTotal;
      existing.questionsAnswered = questionsAnswered;
      await this.enrichedProfileRepository.save(existing);
    }
  }
}
