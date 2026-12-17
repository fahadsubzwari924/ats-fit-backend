import { Inject, Injectable, Logger } from '@nestjs/common';
import type IORedis from 'ioredis';
import { TooManyRequestsException } from '../../../../shared/exceptions/custom-http-exceptions';
import { GENERATION_RENDER } from '../constants/generation-render.constants';

/**
 * 20 template re-renders per user per clock hour (J9). A Redis counter per
 * user and hour (INCR, EXPIRE on the first hit), so every API instance
 * shares it. If Redis is down the render is allowed (logged): a render costs
 * CPU, never a credit.
 */
@Injectable()
export class GenerationRenderThrottleService {
  private readonly logger = new Logger(GenerationRenderThrottleService.name);

  constructor(
    @Inject(GENERATION_RENDER.REDIS_PROVIDER_TOKEN)
    private readonly redis: IORedis,
  ) {}

  /** Counts this attempt; 429 once the hour's renders are used up. */
  async assertCanRender(userId: string, now = Date.now()): Promise<void> {
    const windowMs = GENERATION_RENDER.WINDOW_SECONDS * 1000;
    const windowIndex = Math.floor(now / windowMs);
    const key = `${GENERATION_RENDER.THROTTLE_KEY_PREFIX}:${userId}:${windowIndex}`;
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
    if (attempts > GENERATION_RENDER.MAX_PER_HOUR) {
      const retryAfterSeconds = Math.ceil(
        ((windowIndex + 1) * windowMs - now) / 1000,
      );
      throw new TooManyRequestsException(
        `You can change the template ${GENERATION_RENDER.MAX_PER_HOUR} times an hour. Try again later.`,
        undefined,
        undefined,
        { retryAfterSeconds, limit: GENERATION_RENDER.MAX_PER_HOUR },
      );
    }
  }
}
