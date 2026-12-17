import { Injectable, Logger } from '@nestjs/common';
import { ClaudeService } from '../../../shared/modules/external/services/claude.service';
import { PromptService } from '../../../shared/services/prompt.service';
import { CacheService } from '../../../shared/services/cache.service';
import { InternalServerErrorException } from '../../../shared/exceptions/custom-http-exceptions';
import { ERROR_CODES } from '../../../shared/constants/error-codes';
import {
  TEMP_COVER_LETTER,
  MAX_TOKENS_COVER_LETTER,
} from '../../../shared/constants/resume-tailoring.constants';
import { COVER_LETTER_PROMPT_VERSION } from '../../../shared/constants/prompt-versions.constants';
import { RETURN_COVER_LETTER_TOOL } from '../types/claude-tools';
import { CoverLetterResult } from '../interfaces/cover-letter.interface';
import type { CoverLetterWritingInput } from '../cover-letter/interfaces/cover-letter-state.interface';
import { COVER_LETTER_CACHE_TTL_MS } from '../cover-letter/constants/cover-letter.constants';

@Injectable()
export class CoverLetterGenerationService {
  private readonly logger = new Logger(CoverLetterGenerationService.name);

  constructor(
    private readonly claudeService: ClaudeService,
    private readonly promptService: PromptService,
    private readonly cacheService: CacheService,
  ) {}

  /**
   * Writes a letter from a generation's stored job analysis and resume
   * content (one Claude call; the forced tool is sent as structured output by
   * ClaudeService, KB 1). Saving, state and credits are the caller's job.
   */
  async write(input: CoverLetterWritingInput): Promise<CoverLetterResult> {
    const cacheKey = this.cacheService.generateKey({
      jobPosition: input.jobPosition,
      company: input.companyName,
      candidateName: (
        input.candidateContent?.contactInfo as Record<string, unknown>
      )?.name,
      primaryKeywords: (input.jobAnalysis?.keywords as Record<string, unknown>)
        ?.primary,
      promptVersion: PromptService.COVER_LETTER_PROMPT_VERSION,
    });

    const cached = this.cacheService.get<CoverLetterResult>(
      cacheKey,
      'cover-letter',
    );
    if (cached) {
      this.logger.debug('Cache hit for cover letter generation');
      return cached;
    }

    const { system, user } =
      this.promptService.getCoverLetterGenerationPromptParts(
        input.jobAnalysis,
        input.candidateContent,
        input.companyName,
        input.jobPosition,
      );

    const response = await this.claudeService.chatCompletion({
      messages: [{ role: 'user', content: user }],
      system: [
        { type: 'text', text: system, cache_control: { type: 'ephemeral' } },
      ],
      max_tokens: MAX_TOKENS_COVER_LETTER,
      temperature: TEMP_COVER_LETTER,
      promptId: 'cover-letter',
      promptVersion: COVER_LETTER_PROMPT_VERSION,
      tools: [RETURN_COVER_LETTER_TOOL],
      tool_choice: { type: 'tool', name: 'return_cover_letter' },
    });

    const content = response.choices?.[0]?.message?.content;
    if (!content) {
      throw new InternalServerErrorException(
        'Empty response from AI for cover letter',
        ERROR_CODES.INTERNAL_SERVER,
      );
    }

    const result = this.parseCoverLetterResponse(content);

    this.cacheService.set(cacheKey, result, {
      ttl: COVER_LETTER_CACHE_TTL_MS,
      namespace: 'cover-letter',
    });

    return result;
  }

  private parseCoverLetterResponse(content: string): CoverLetterResult {
    try {
      const parsed = JSON.parse(content) as CoverLetterResult;

      if (!parsed.coverLetter?.opening || !parsed.coverLetter?.body) {
        throw new Error('Invalid cover letter structure');
      }

      if (!Array.isArray(parsed.coverLetter.body)) {
        parsed.coverLetter.body = [String(parsed.coverLetter.body)];
      }

      if (!parsed.metadata) {
        parsed.metadata = {
          keyThemesAddressed: [],
          toneProfile: 'professional-confident',
          wordCount: 0,
        };
      }

      return parsed;
    } catch (error: unknown) {
      this.logger.error('Failed to parse cover letter response', {
        content: content.substring(0, 500),
        error:
          error instanceof Error
            ? error.message
            : typeof error === 'object' && error !== null
              ? JSON.stringify(error)
              : typeof error === 'string'
                ? error
                : typeof error === 'number' || typeof error === 'boolean'
                  ? String(error)
                  : 'unknown',
      });
      throw new InternalServerErrorException(
        'Failed to parse cover letter response',
        ERROR_CODES.AI_RESPONSE_PARSING_FAILED,
      );
    }
  }
}
