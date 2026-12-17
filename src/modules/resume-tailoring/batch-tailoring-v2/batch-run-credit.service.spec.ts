import { BatchRunCreditService } from './batch-run-credit.service';
import { FeatureType } from '../../../database/entities/usage-tracking.entity';
import type { UserContext as AuthUserContext } from '../../auth/types/user-context.type';

const proUser = { userId: 'user-a', plan: 'premium' } as AuthUserContext;

/** A run row whose `batch_credit` moves only when the expected state matches. */
function setup(initial: 'none' | 'charged' | 'refunded') {
  const run = { batch_credit: initial };
  const runRepo = {
    update: jest.fn((_where: unknown, patch: { batch_credit: string }) => {
      run.batch_credit = patch.batch_credit as typeof initial;
      return Promise.resolve({ affected: 1 });
    }),
    query: jest.fn((_sql: string, [, from, to]: string[]) => {
      if (run.batch_credit !== from) return Promise.resolve([[], 0]);
      run.batch_credit = to as typeof initial;
      return Promise.resolve([[{ user_id: 'user-a' }], 1]);
    }),
  };
  const rateLimitService = {
    recordUsage: jest.fn().mockResolvedValue(undefined),
    releaseUsage: jest.fn().mockResolvedValue(undefined),
  };
  const credit = new BatchRunCreditService(
    runRepo as never,
    rateLimitService as never,
  );
  return { run, credit, rateLimitService };
}

describe('BatchRunCreditService', () => {
  it('charge uses one batch run and marks the run charged', async () => {
    const { run, credit, rateLimitService } = setup('none');
    await credit.charge(proUser, 'run-1');
    expect(rateLimitService.recordUsage).toHaveBeenCalledWith(
      proUser,
      FeatureType.RESUME_BATCH_GENERATION,
    );
    expect(run.batch_credit).toBe('charged');
  });

  it('refunds a charged run once, however often it is asked', async () => {
    const { run, credit, rateLimitService } = setup('charged');
    await credit.refund('run-1');
    await credit.refund('run-1');
    expect(rateLimitService.releaseUsage).toHaveBeenCalledTimes(1);
    expect(rateLimitService.releaseUsage).toHaveBeenCalledWith(
      'user-a',
      FeatureType.RESUME_BATCH_GENERATION,
    );
    expect(run.batch_credit).toBe('refunded');
  });

  it('never refunds a run that was not charged (1-job runs)', async () => {
    const { credit, rateLimitService } = setup('none');
    await credit.refund('run-1');
    expect(rateLimitService.releaseUsage).not.toHaveBeenCalled();
  });

  it('a retry that finishes a job in a refunded run charges it again, once', async () => {
    const { run, credit, rateLimitService } = setup('refunded');
    await credit.chargeAgainIfRefunded(proUser, 'run-1');
    await credit.chargeAgainIfRefunded(proUser, 'run-1');
    expect(rateLimitService.recordUsage).toHaveBeenCalledTimes(1);
    expect(run.batch_credit).toBe('charged');
  });

  it('charging again does nothing for a run that is still charged', async () => {
    const { credit, rateLimitService } = setup('charged');
    await credit.chargeAgainIfRefunded(proUser, 'run-1');
    expect(rateLimitService.recordUsage).not.toHaveBeenCalled();
  });

  it('never throws when the usage write fails', async () => {
    const { credit, rateLimitService } = setup('charged');
    rateLimitService.releaseUsage.mockRejectedValue(new Error('db down'));
    await expect(credit.refund('run-1')).resolves.toBeUndefined();
  });
});
