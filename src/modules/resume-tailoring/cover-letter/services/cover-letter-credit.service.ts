import { Injectable, Logger } from '@nestjs/common';
import { RateLimitService } from '../../../rate-limit/rate-limit.service';
import { FeatureType } from '../../../../database/entities/usage-tracking.entity';
import { ForbiddenException } from '../../../../shared/exceptions/custom-http-exceptions';
import { ERROR_CODES } from '../../../../shared/constants/error-codes';
import type { UserContext } from '../../../auth/types/user-context.type';
import { COVER_LETTER_MESSAGES } from '../constants/cover-letter.constants';

/**
 * Cover-letter credits (TODO 4, L2). Checked only before a new write, so a
 * user at the limit still gets the letter they have; used only once a new
 * letter is saved, so a repeat, a lost race or a failed write costs nothing.
 */
@Injectable()
export class CoverLetterCreditService {
  private readonly logger = new Logger(CoverLetterCreditService.name);

  constructor(private readonly rateLimitService: RateLimitService) {}

  /** 403 RATE_LIMIT_EXCEEDED when this month's letters are used up. */
  async assertCanWrite(userContext: UserContext): Promise<void> {
    const usage = await this.rateLimitService.checkRateLimit(
      userContext,
      FeatureType.COVER_LETTER,
    );
    if (usage.allowed) return;
    throw new ForbiddenException(
      COVER_LETTER_MESSAGES.limitReached,
      ERROR_CODES.RATE_LIMIT_EXCEEDED,
      undefined,
      {
        feature: FeatureType.COVER_LETTER,
        currentUsage: usage.currentUsage,
        limit: usage.limit,
        remaining: usage.remaining,
        resetDate: usage.resetDate,
        userType: userContext.userType,
        plan: userContext.plan,
      },
    );
  }

  /** One letter used. The letter is saved already: a failure is logged. */
  async recordWrite(
    userContext: UserContext,
    generationId: string,
  ): Promise<void> {
    try {
      await this.rateLimitService.recordUsage(
        userContext,
        FeatureType.COVER_LETTER,
      );
    } catch (error) {
      this.logger.error(
        `Failed to record cover letter usage for generation ${generationId}: ${(error as Error).message}`,
      );
    }
  }
}
