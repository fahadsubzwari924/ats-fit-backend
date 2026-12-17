import { RateLimitService } from './rate-limit.service';
import { FeatureType } from '../../database/entities/usage-tracking.entity';
import type { UserContext } from '../auth/types/user-context.type';

const user = {
  userId: 'user-a',
  userType: 'registered',
  plan: 'premium',
  ipAddress: '127.0.0.1',
  userAgent: 'jest',
} as UserContext;

/** In-memory usage table behind a lock that runs callers one at a time. */
function setup() {
  const rows: Array<{ usage_count: number; last_used_at?: Date }> = [];
  const lockQueries: unknown[][] = [];
  let lock = Promise.resolve();
  const repository = {
    findOne: jest.fn(() => Promise.resolve(rows[0] ?? null)),
    create: jest.fn((row: { usage_count: number }) => row),
    save: jest.fn(async (row: { usage_count: number }) => {
      await new Promise((resolve) => setImmediate(resolve));
      if (!rows.includes(row)) rows.push(row);
      return row;
    }),
  };
  const manager = {
    query: jest.fn((sql: string, params: unknown[]) => {
      lockQueries.push([sql, ...params]);
      return Promise.resolve();
    }),
    getRepository: () => repository,
  };
  const usageRepo = {
    manager: {
      transaction: (work: (m: typeof manager) => Promise<unknown>) => {
        const run = lock.then(() => work(manager));
        lock = run.then(
          () => undefined,
          () => undefined,
        );
        return run;
      },
    },
  };
  const service = new RateLimitService(usageRepo as never, {} as never);
  return { service, rows, lockQueries };
}

describe('RateLimitService.recordUsage', () => {
  it('three jobs finishing together count three on one row', async () => {
    const { service, rows, lockQueries } = setup();
    await Promise.all(
      [1, 2, 3].map(() =>
        service.recordUsage(user, FeatureType.RESUME_GENERATION),
      ),
    );
    expect(rows).toHaveLength(1);
    expect(rows[0].usage_count).toBe(3);
    expect(lockQueries[0][0]).toContain('pg_advisory_xact_lock');
    expect(lockQueries[0][1]).toContain('user-a:resume_generation');
  });
});

describe('RateLimitService.releaseUsage', () => {
  it('gives back one use, never going below zero', async () => {
    const { service, rows } = setup();
    await service.recordUsage(user, FeatureType.RESUME_BATCH_GENERATION);
    await service.releaseUsage('user-a', FeatureType.RESUME_BATCH_GENERATION);
    await service.releaseUsage('user-a', FeatureType.RESUME_BATCH_GENERATION);
    expect(rows[0].usage_count).toBe(0);
  });
});
