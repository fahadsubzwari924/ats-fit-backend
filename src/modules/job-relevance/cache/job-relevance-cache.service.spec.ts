import { JobRelevanceCacheService } from './job-relevance-cache.service';

const JOB_DESCRIPTION = 'Senior TypeScript engineer';

describe('JobRelevanceCacheService.buildKey', () => {
  const cache = new JobRelevanceCacheService({} as never);

  it('uses the v7 namespace and scopes the key by user and extract', () => {
    const key = cache.buildKey(
      { userId: 'user-a', extractId: 'extract-1', profileVersion: 0 },
      JOB_DESCRIPTION,
    );

    expect(key).toMatch(/^relevance:v8:user-a:extract-1:0:[0-9a-f]{40}$/);
  });

  it('gives two users different keys for the same job and profile version', () => {
    const scope = { extractId: null, profileVersion: 0 };

    const keyA = cache.buildKey(
      { ...scope, userId: 'user-a' },
      JOB_DESCRIPTION,
    );
    const keyB = cache.buildKey(
      { ...scope, userId: 'user-b' },
      JOB_DESCRIPTION,
    );

    expect(keyA).not.toEqual(keyB);
  });

  it('gives the same user the same key for whitespace/case variants of a job', () => {
    const scope = {
      userId: 'user-a',
      extractId: 'extract-1',
      profileVersion: 2,
    };

    expect(cache.buildKey(scope, JOB_DESCRIPTION)).toEqual(
      cache.buildKey(scope, `  senior   typescript ENGINEER `),
    );
  });
});
