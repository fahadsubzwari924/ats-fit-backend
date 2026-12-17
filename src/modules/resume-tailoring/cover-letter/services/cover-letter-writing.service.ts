import { Injectable, Logger } from '@nestjs/common';
import { BadRequestException } from '../../../../shared/exceptions/custom-http-exceptions';
import { ERROR_CODES } from '../../../../shared/constants/error-codes';
import type { SignedInUserContext } from '../interfaces/cover-letter-state.interface';
import { CoverLetterGenerationService } from '../../services/cover-letter-generation.service';
import { COVER_LETTER_MESSAGES } from '../constants/cover-letter.constants';
import { CoverLetterStatus } from '../enums/cover-letter-status.enum';
import type { CoverLetterView } from '../interfaces/cover-letter-view.interface';
import { CoverLetterStateRepository } from '../repositories/cover-letter-state.repository';
import {
  effectiveStatus,
  writingStaleBefore,
} from '../utils/cover-letter-view.mapper';
import { CoverLetterCreditService } from './cover-letter-credit.service';
import { CoverLetterViewService } from './cover-letter-view.service';

/**
 * POST /resume-tailoring/cover-letter (L2, TODO 4). Writes the letter of one
 * of the user's tailored resumes, at most once:
 * - a letter that exists is returned as is (no limit check, no credit);
 * - a write in progress is returned as `{status: 'writing'}`;
 * - otherwise the limit is checked and the write is claimed with one
 *   conditional UPDATE, so a double click starts (and pays for) one write;
 * - the credit is used only when the letter is saved; a failed write marks
 *   the letter `failed` and costs nothing;
 * - after the user changed lines (J6) it is written from their resume.
 */
@Injectable()
export class CoverLetterWritingService {
  private readonly logger = new Logger(CoverLetterWritingService.name);

  constructor(
    private readonly states: CoverLetterStateRepository,
    private readonly views: CoverLetterViewService,
    private readonly credits: CoverLetterCreditService,
    private readonly generator: CoverLetterGenerationService,
  ) {}

  async write(
    generationId: string,
    userContext: SignedInUserContext,
  ): Promise<CoverLetterView> {
    const { userId } = userContext;
    const state = await this.views.findOwnedState(generationId, userId);
    const status = effectiveStatus(state, new Date());
    if (
      status === CoverLetterStatus.READY ||
      status === CoverLetterStatus.WRITING
    ) {
      return this.views.viewOf(state, userId);
    }

    const storedInput = await this.states.findWritingInput(
      generationId,
      userId,
    );
    if (!storedInput) {
      throw new BadRequestException(
        COVER_LETTER_MESSAGES.tailorFirst,
        ERROR_CODES.BAD_REQUEST,
      );
    }
    await this.credits.assertCanWrite(userContext);

    const startedAt = new Date();
    const isClaimed = await this.states.claimWriting(
      generationId,
      userId,
      startedAt,
      writingStaleBefore(startedAt),
    );
    if (!isClaimed) return this.views.getView(generationId, userId);

    try {
      const input = storedInput.hasUsersResume
        ? await this.views.withUsersResume(storedInput, generationId, userId)
        : storedInput;
      const letter = await this.generator.write(input);
      const isSaved = await this.states.completeWriting(
        generationId,
        startedAt,
        letter,
      );
      if (isSaved) await this.credits.recordWrite(userContext, generationId);
    } catch (error) {
      this.logger.warn(
        `Cover letter write failed for generation ${generationId}: ${(error as Error).message}`,
      );
      await this.states.failWriting(generationId, startedAt);
      throw error;
    }
    return this.views.getView(generationId, userId);
  }
}
