import { HttpStatus } from '@nestjs/common';
import { GENERATION_RENDER } from '../constants/generation-render.constants';
import { GenerationRenderThrottleService } from './generation-render-throttle.service';

function fakeRedis() {
  const counters = new Map<string, number>();
  return {
    counters,
    incr: jest.fn((key: string) => {
      counters.set(key, (counters.get(key) ?? 0) + 1);
      return Promise.resolve(counters.get(key));
    }),
    expire: jest.fn().mockResolvedValue(1),
  };
}

describe('GenerationRenderThrottleService', () => {
  const at = Date.UTC(2026, 11, 17, 10, 15);

  it(`allows ${GENERATION_RENDER.MAX_PER_HOUR} renders an hour, then 429`, async () => {
    const redis = fakeRedis();
    const throttle = new GenerationRenderThrottleService(redis as never);
    for (let i = 0; i < GENERATION_RENDER.MAX_PER_HOUR; i++) {
      await throttle.assertCanRender('user-a', at);
    }
    await expect(throttle.assertCanRender('user-a', at)).rejects.toMatchObject({
      status: HttpStatus.TOO_MANY_REQUESTS,
    });
    expect(redis.expire).toHaveBeenCalledTimes(1);
  });

  it('counts each user separately and starts again next hour', async () => {
    const redis = fakeRedis();
    const throttle = new GenerationRenderThrottleService(redis as never);
    for (let i = 0; i < GENERATION_RENDER.MAX_PER_HOUR; i++) {
      await throttle.assertCanRender('user-a', at);
    }
    await expect(
      throttle.assertCanRender('user-b', at),
    ).resolves.toBeUndefined();
    await expect(
      throttle.assertCanRender('user-a', at + 60 * 60 * 1000),
    ).resolves.toBeUndefined();
  });

  it('allows the render when Redis is down', async () => {
    const throttle = new GenerationRenderThrottleService({
      incr: jest.fn().mockRejectedValue(new Error('ECONNREFUSED')),
    } as never);
    await expect(
      throttle.assertCanRender('user-a', at),
    ).resolves.toBeUndefined();
  });
});
