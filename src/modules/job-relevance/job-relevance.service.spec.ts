import { ConfigService } from '@nestjs/config';
import { JobRelevanceService } from './job-relevance.service';
import { JobRelevanceCacheService } from './cache/job-relevance-cache.service';
import { JobRelevanceKeywordFastPathService } from './fast-path/job-relevance-keyword-fast-path.service';
import { JobRelevanceLlmClient } from './clients/job-relevance-llm.client';
import { JobRelevanceEngine } from './enums/job-relevance-engine.enum';
import { JobRelevanceVerdict } from './enums/job-relevance-verdict.enum';
import { JobRelevanceDimensionLabel } from './enums/job-relevance-dimension-label.enum';
import { JobRelevanceSkipReason } from './enums/job-relevance-skip-reason.enum';
import type { JobRelevanceResult } from './interfaces/job-relevance.interface';
import type { JobRelevanceInput } from './interfaces/job-relevance-input.interface';
import { RateLimitService } from '../rate-limit/rate-limit.service';
import { FeatureType } from '../../database/entities/usage-tracking.entity';
import { UserPlan, UserType } from '../../database/entities/user.entity';
import type { TailoredContent } from '../resume-tailoring/interfaces/resume-extracted-keywords.interface';
import type { UserContext } from '../resume-tailoring/interfaces/user-context.interface';

const FREE_FIT_CHECK_LIMIT = 10;
const PRO_FIT_CHECK_LIMIT = 100;
const JOB_DESCRIPTION = 'Senior TypeScript engineer building NestJS services.';
const PROFILE_CONTENT = {
  summary: 'TypeScript engineer',
} as never as TailoredContent;

type Row = Record<string, unknown>;

/**
 * Mirrors TypeORM 0.3 `where` semantics: keys whose value is `undefined` are
 * dropped from the query, so they match every row.
 */
const matchesWhere = (row: Row, where: Row): boolean =>
  Object.entries(where).every(
    ([key, value]) => value === undefined || row[key] === value,
  );

function buildRateLimitService(usageByUser: Record<string, number>) {
  const now = new Date();
  const configs: Row[] = [
    {
      plan: UserPlan.FREEMIUM,
      user_type: UserType.REGISTERED,
      feature_type: FeatureType.JOB_RELEVANCE_SCORE,
      monthly_limit: FREE_FIT_CHECK_LIMIT,
      is_active: true,
    },
    {
      plan: UserPlan.PREMIUM,
      user_type: UserType.REGISTERED,
      feature_type: FeatureType.JOB_RELEVANCE_SCORE,
      monthly_limit: PRO_FIT_CHECK_LIMIT,
      is_active: true,
    },
  ];
  const usageRows: Row[] = Object.entries(usageByUser).map(
    ([userId, count]) => ({
      user_id: userId,
      feature_type: FeatureType.JOB_RELEVANCE_SCORE,
      month: now.getMonth() + 1,
      year: now.getFullYear(),
      usage_count: count,
    }),
  );
  const configRepo = {
    findOne: jest.fn(
      async ({ where }: { where: Row }) =>
        configs.find((config) => matchesWhere(config, where)) ?? null,
    ),
  };
  const usageRepo = {
    findOne: jest.fn(
      async ({ where }: { where: Row }) =>
        usageRows.find((row) => matchesWhere(row, where)) ?? null,
    ),
    create: jest.fn((row: Row) => row),
    save: jest.fn(async (row: Row) => {
      if (!usageRows.includes(row)) usageRows.push(row);
      return row;
    }),
  };
  // recordUsage reads and writes inside a locked transaction.
  const manager = {
    query: jest.fn(async () => undefined),
    getRepository: () => usageRepo,
  };
  const usageRepoWithManager = {
    ...usageRepo,
    manager: {
      transaction: (work: (m: typeof manager) => Promise<unknown>) =>
        work(manager),
    },
  };
  return new RateLimitService(
    usageRepoWithManager as never,
    configRepo as never,
  );
}

function buildLlmResult(strength: string): JobRelevanceResult {
  const aligned = { score: 80, label: JobRelevanceDimensionLabel.ALIGNED };
  return {
    score: 80,
    verdict: JobRelevanceVerdict.HIGH,
    dimensions: {
      techStack: aligned,
      roleType: aligned,
      experienceLevel: aligned,
    },
    gaps: [],
    strengths: [strength],
    engine: JobRelevanceEngine.LLM,
    model: 'test-model',
    latencyMs: 1,
    cacheKey: null,
    computedAt: new Date().toISOString(),
    acknowledgedLowFit: false,
  };
}

const userContextFor = (
  userId: string,
  plan: 'freemium' | 'premium',
): UserContext => ({
  userId,
  userType: UserType.REGISTERED,
  plan,
  isPremium: plan === 'premium',
});

const inputFor = (
  userContext: UserContext,
  extractId = 'extract-1',
): JobRelevanceInput => ({
  userContext,
  profile: { kind: 'extracted', extractId, content: PROFILE_CONTENT },
  jobPosition: 'Engineer',
  companyName: 'Acme',
  jobDescription: JOB_DESCRIPTION,
});

describe('JobRelevanceService', () => {
  let redisStore: Map<string, string>;
  let llm: { score: jest.Mock };

  const buildService = (usageByUser: Record<string, number> = {}) => {
    const redis = {
      get: jest.fn(async (key: string) => redisStore.get(key) ?? null),
      set: jest.fn(async (key: string, value: string) => {
        redisStore.set(key, value);
        return 'OK';
      }),
    };
    const fastPath = { tryScore: jest.fn(() => null) };
    const config = { get: jest.fn(() => 'true') };
    return new JobRelevanceService(
      new JobRelevanceCacheService(redis as never),
      fastPath as unknown as JobRelevanceKeywordFastPathService,
      llm as unknown as JobRelevanceLlmClient,
      config as unknown as ConfigService,
      buildRateLimitService(usageByUser),
    );
  };

  beforeEach(() => {
    redisStore = new Map();
    let call = 0;
    llm = {
      score: jest.fn(async () => buildLlmResult(`strength-${++call}`)),
    };
  });

  describe('cache isolation between users', () => {
    it('does not serve one user the cached fit result of another user for the same job', async () => {
      const service = buildService();

      const first = await service.score(
        inputFor(userContextFor('user-a', 'freemium')),
      );
      const second = await service.score(
        inputFor(userContextFor('user-b', 'freemium')),
      );

      expect(llm.score).toHaveBeenCalledTimes(2);
      expect(second.engine).toBe(JobRelevanceEngine.LLM);
      expect(second.strengths).not.toEqual(first.strengths);
      expect(second.cacheKey).not.toEqual(first.cacheKey);
    });

    it('serves the same user a cache hit for the same job and resume', async () => {
      const service = buildService();
      const user = userContextFor('user-a', 'freemium');

      await service.score(inputFor(user));
      const second = await service.score(inputFor(user));

      expect(llm.score).toHaveBeenCalledTimes(1);
      expect(second.engine).toBe(JobRelevanceEngine.CACHE_HIT);
    });

    it('does not reuse a fit result after the user replaces their resume', async () => {
      const service = buildService();
      const user = userContextFor('user-a', 'freemium');

      await service.score(inputFor(user, 'extract-old'));
      const afterReplace = await service.score(inputFor(user, 'extract-new'));

      expect(llm.score).toHaveBeenCalledTimes(2);
      expect(afterReplace.engine).toBe(JobRelevanceEngine.LLM);
    });
  });

  describe('fit-check limit uses the caller plan', () => {
    it('lets a Pro user past 10 fit checks keep checking', async () => {
      const service = buildService({ 'pro-user': FREE_FIT_CHECK_LIMIT });

      const result = await service.score(
        inputFor(userContextFor('pro-user', 'premium')),
      );

      expect(result.unavailableReason).toBeUndefined();
      expect(result.engine).toBe(JobRelevanceEngine.LLM);
      expect(result.fitChecksRemaining).toBe(
        PRO_FIT_CHECK_LIMIT - FREE_FIT_CHECK_LIMIT - 1,
      );
    });

    it('stops a Free user at 10 fit checks', async () => {
      const service = buildService({ 'free-user': FREE_FIT_CHECK_LIMIT });

      const result = await service.score(
        inputFor(userContextFor('free-user', 'freemium')),
      );

      expect(result.unavailableReason).toBe(
        JobRelevanceSkipReason.QUOTA_EXHAUSTED,
      );
      expect(result.fitCheckUsed).toBe(false);
      expect(result.fitChecksRemaining).toBe(0);
      expect(llm.score).not.toHaveBeenCalled();
    });
  });

  describe('fit-check usage reporting', () => {
    it('reports a used fit check and the remaining count after an LLM score', async () => {
      const service = buildService({ 'free-user': 3 });

      const result = await service.score(
        inputFor(userContextFor('free-user', 'freemium')),
      );

      expect(result.fitCheckUsed).toBe(true);
      expect(result.fitChecksRemaining).toBe(FREE_FIT_CHECK_LIMIT - 4);
    });

    it('reports no fit check used on a cache hit', async () => {
      const service = buildService({ 'free-user': 3 });
      const user = userContextFor('free-user', 'freemium');

      await service.score(inputFor(user));
      const cached = await service.score(inputFor(user));

      expect(cached.engine).toBe(JobRelevanceEngine.CACHE_HIT);
      expect(cached.fitCheckUsed).toBe(false);
      expect(cached.fitChecksRemaining).toBe(FREE_FIT_CHECK_LIMIT - 4);
    });

    it('does not store per-request usage fields in the shared cache', async () => {
      const service = buildService();

      await service.score(inputFor(userContextFor('user-a', 'freemium')));

      const [stored] = [...redisStore.values()];
      expect(JSON.parse(stored)).not.toHaveProperty('fitCheckUsed');
      expect(JSON.parse(stored)).not.toHaveProperty('fitChecksRemaining');
    });
  });
});
