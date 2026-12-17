import { Inject, Injectable, Logger } from '@nestjs/common';
import type IORedis from 'ioredis';
import { TooManyRequestsException } from '../../../../shared/exceptions/custom-http-exceptions';
import { GENERATION_RENDER } from '../constants/generation-render.constants';
import {
  CHANGE_DECISION,
  CHANGE_DECISION_MESSAGES,
} from '../constants/change-decision.constants';
import type { RenderBudget } from '../interfaces/generation-render.interface';

const TEMPLATE_CHANGES: RenderBudget = {
  keyPrefix: GENERATION_RENDER.THROTTLE_KEY_PREFIX,
  maxPerHour: GENERATION_RENDER.MAX_PER_HOUR,
  message: `You can change the template ${GENERATION_RENDER.MAX_PER_HOUR} times an hour. Try again later.`,
};

const DECISION_RENDERS: RenderBudget = {
  keyPrefix: CHANGE_DECISION.THROTTLE_KEY_PREFIX,
  maxPerHour: CHANGE_DECISION.MAX_RENDERS_PER_HOUR,
  message: CHANGE_DECISION_MESSAGES.tooManyRenders,
};

/**
 * Hourly render budgets per user: 20 template re-renders (J9) and, apart,
 * 120 PDFs rebuilt by accept / revert / edit decisions (J6). A Redis counter
 * per user, budget and clock hour (INCR, EXPIRE on the first hit), so every
 * API instance shares it. If Redis is down the render is allowed (logged):
 * a render costs CPU, never a credit.
 */
@Injectable()
export class GenerationRenderThrottleService {
  private readonly logger = new Logger(GenerationRenderThrottleService.name);

  constructor(
    @Inject(GENERATION_RENDER.REDIS_PROVIDER_TOKEN)
    private readonly redis: IORedis,
  ) {}

  /** Counts this template change; 429 once the hour's are used up. */
  assertCanRender(userId: string, now = Date.now()): Promise<void> {
    return this.consume(TEMPLATE_CHANGES, userId, now);
  }

  /** Counts a PDF rebuilt by a decision; 429 once the hour's are used up. */
  assertCanRenderDecision(userId: string, now = Date.now()): Promise<void> {
    return this.consume(DECISION_RENDERS, userId, now);
  }

  private async consume(
    budget: RenderBudget,
    userId: string,
    now: number,
  ): Promise<void> {
    const windowMs = GENERATION_RENDER.WINDOW_SECONDS * 1000;
    const windowIndex = Math.floor(now / windowMs);
    const key = `${budget.keyPrefix}:${userId}:${windowIndex}`;
    let attempts: number;
    try {
      attempts = await this.redis.incr(key);
      if (attempts === 1) {
        await this.redis.expire(key, GENERATION_RENDER.WINDOW_SECONDS);
      }
    } catch (error) {
      this.logger.warn(
        `Render throttle unavailable, allowing the render: ${(error as Error).message}`,
      );
      return;
    }
    if (attempts > budget.maxPerHour) {
      const retryAfterSeconds = Math.ceil(
        ((windowIndex + 1) * windowMs - now) / 1000,
      );
      throw new TooManyRequestsException(budget.message, undefined, undefined, {
        retryAfterSeconds,
        limit: budget.maxPerHour,
      });
    }
  }
}
