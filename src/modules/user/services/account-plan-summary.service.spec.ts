import { In, MoreThan, Repository } from 'typeorm';
import {
  RegistrationType,
  User,
  UserPlan,
} from '../../../database/entities/user.entity';
import { UserSubscription } from '../../../database/entities/user-subscription.entity';
import { SubscriptionStatus } from '../../subscription/enums/subscription-status.enum';
import { PlanSource } from '../../../shared/enums/plan-source.enum';
import { IFeatureUsage } from '../../../shared/interfaces';
import { SignInMethod } from '../enums/sign-in-method.enum';
import { AccountPlanSummaryService } from './account-plan-summary.service';

const now = new Date('2026-12-17T12:00:00Z');

function usage(feature: string, allowed: number, used: number): IFeatureUsage {
  return {
    feature,
    allowed,
    used,
    remaining: Math.max(0, allowed - used),
    usagePercentage: '0%',
    resetDate: new Date('2027-01-01T00:00:00Z'),
    cycleStart: new Date('2026-12-01T00:00:00Z'),
    daysRemaining: 15,
  };
}

function userWith(overrides: Partial<User>): User {
  return Object.assign(new User(), {
    id: 'user-1',
    registration_type: RegistrationType.GENERAL,
    plan: UserPlan.FREEMIUM,
    is_beta_user: false,
    beta_access_until: null,
    ...overrides,
  });
}

describe('AccountPlanSummaryService', () => {
  let subscriptionRepo: { exists: jest.Mock; existsBy: jest.Mock };
  let service: AccountPlanSummaryService;

  beforeEach(() => {
    subscriptionRepo = {
      exists: jest.fn().mockResolvedValue(false),
      existsBy: jest.fn().mockResolvedValue(false),
    };
    service = new AccountPlanSummaryService(
      subscriptionRepo as unknown as Repository<UserSubscription>,
    );
  });

  it('Google user signs in with google', async () => {
    const summary = await service.summarize(
      userWith({ registration_type: RegistrationType.GOOGLE }),
      [],
      now,
    );
    expect(summary.signInMethod).toBe(SignInMethod.GOOGLE);
  });

  it('email user signs in with password', async () => {
    const summary = await service.summarize(userWith({}), [], now);
    expect(summary.signInMethod).toBe(SignInMethod.PASSWORD);
  });

  it('checks paid subscriptions for this user only', async () => {
    subscriptionRepo.existsBy.mockResolvedValue(true);
    await service.summarize(userWith({ id: 'user-9' }), [], now);
    expect(subscriptionRepo.exists).toHaveBeenCalledWith({
      where: [
        {
          user_id: 'user-9',
          status: In([SubscriptionStatus.ACTIVE, SubscriptionStatus.PAST_DUE]),
        },
        {
          user_id: 'user-9',
          status: SubscriptionStatus.SCHEDULED_CANCEL,
          ends_at: MoreThan(now),
        },
      ],
    });
  });

  it('active beta user: plan source beta with betaEndsOn', async () => {
    const until = new Date('2027-01-31T00:00:00Z');
    const summary = await service.summarize(
      userWith({ is_beta_user: true, beta_access_until: until }),
      [],
      now,
    );
    expect(summary).toMatchObject({
      planSource: PlanSource.BETA,
      betaEndsOn: until,
    });
  });

  it('beta user with a paid subscription: plan source subscription', async () => {
    subscriptionRepo.existsBy.mockResolvedValue(true);
    subscriptionRepo.exists.mockResolvedValue(true);
    const summary = await service.summarize(
      userWith({
        is_beta_user: true,
        beta_access_until: new Date('2027-01-31T00:00:00Z'),
      }),
      [],
      now,
    );
    expect(summary).toMatchObject({
      planSource: PlanSource.SUBSCRIPTION,
      betaEndsOn: null,
    });
  });

  it('beta ended: free', async () => {
    const summary = await service.summarize(
      userWith({
        is_beta_user: true,
        beta_access_until: new Date('2026-12-01T00:00:00Z'),
      }),
      [],
      now,
    );
    expect(summary).toMatchObject({
      planSource: PlanSource.FREE,
      betaEndsOn: null,
    });
  });

  it('premium user with no paid subscription and no active beta: granted', async () => {
    const summary = await service.summarize(
      userWith({ plan: UserPlan.PREMIUM }),
      [],
      now,
    );
    expect(summary.planSource).toBe(PlanSource.GRANTED);
  });

  it('no subscription rows at all: skips the paid-subscription query', async () => {
    await service.summarize(userWith({ id: 'user-9' }), [], now);
    expect(subscriptionRepo.existsBy).toHaveBeenCalledWith({
      user_id: 'user-9',
    });
    expect(subscriptionRepo.exists).not.toHaveBeenCalled();
  });

  it('premium user with only past subscription rows: free, not granted', async () => {
    subscriptionRepo.existsBy.mockResolvedValue(true);
    subscriptionRepo.exists.mockResolvedValue(false);
    const summary = await service.summarize(
      userWith({ plan: UserPlan.PREMIUM }),
      [],
      now,
    );
    expect(summary.planSource).toBe(PlanSource.FREE);
  });

  it('credits reset at 00:00 UTC on the 1st of next month', async () => {
    const summary = await service.summarize(userWith({}), [], now);
    expect(summary.creditsResetOn.toISOString()).toBe(
      '2027-01-01T00:00:00.000Z',
    );
  });

  it('labels each feature and keeps used, limit and remaining', async () => {
    const summary = await service.summarize(
      userWith({}),
      [
        usage('resume_generation', 3, 1),
        usage('cover_letter', 1, 0),
        usage('job_relevance_score', 10, 4),
      ],
      now,
    );
    expect(summary.credits).toEqual([
      {
        feature: 'resume_generation',
        label: 'Tailored resumes',
        used: 1,
        limit: 3,
        remaining: 2,
      },
      {
        feature: 'cover_letter',
        label: 'Cover letters',
        used: 0,
        limit: 1,
        remaining: 1,
      },
      {
        feature: 'job_relevance_score',
        label: 'Fit checks',
        used: 4,
        limit: 10,
        remaining: 6,
      },
    ]);
  });

  it('an unbounded limit is reported as null (unlimited)', async () => {
    const summary = await service.summarize(
      userWith({}),
      [usage('resume_generation', Infinity, 5)],
      now,
    );
    expect(summary.credits[0]).toMatchObject({ limit: null, remaining: null });
  });
});
