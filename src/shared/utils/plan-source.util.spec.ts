import { UserPlan } from '../../database/entities/user.entity';
import { PlanSource } from '../enums/plan-source.enum';
import { resolvePlanSource } from './plan-source.util';

describe('resolvePlanSource', () => {
  const now = new Date('2026-12-17T12:00:00Z');
  const future = new Date('2027-01-31T00:00:00Z');
  const past = new Date('2026-11-30T00:00:00Z');
  const noSubscriptions = {
    hasPaidSubscription: false,
    hasAnySubscription: false,
  };
  const paidSubscription = {
    hasPaidSubscription: true,
    hasAnySubscription: true,
  };
  const pastSubscriptionOnly = {
    hasPaidSubscription: false,
    hasAnySubscription: true,
  };

  it('active beta without a paid subscription is beta until beta_access_until', () => {
    expect(
      resolvePlanSource(
        {
          plan: UserPlan.FREEMIUM,
          is_beta_user: true,
          beta_access_until: future,
        },
        noSubscriptions,
        now,
      ),
    ).toEqual({
      planSource: PlanSource.BETA,
      betaEndsOn: future,
      betaEndedOn: null,
    });
  });

  it('a paid subscription wins over active beta', () => {
    expect(
      resolvePlanSource(
        {
          plan: UserPlan.FREEMIUM,
          is_beta_user: true,
          beta_access_until: future,
        },
        paidSubscription,
        now,
      ),
    ).toEqual({
      planSource: PlanSource.SUBSCRIPTION,
      betaEndsOn: null,
      betaEndedOn: null,
    });
  });

  it('after beta ends the user is free and betaEndedOn is the past date', () => {
    expect(
      resolvePlanSource(
        {
          plan: UserPlan.FREEMIUM,
          is_beta_user: true,
          beta_access_until: past,
        },
        noSubscriptions,
        now,
      ),
    ).toEqual({
      planSource: PlanSource.FREE,
      betaEndsOn: null,
      betaEndedOn: past,
    });
  });

  it('a user who was never in beta is free with no beta dates', () => {
    expect(
      resolvePlanSource(
        {
          plan: UserPlan.FREEMIUM,
          is_beta_user: false,
          beta_access_until: null,
        },
        noSubscriptions,
        now,
      ),
    ).toEqual({
      planSource: PlanSource.FREE,
      betaEndsOn: null,
      betaEndedOn: null,
    });
  });

  it('ignores beta_access_until when the user is not flagged as beta', () => {
    expect(
      resolvePlanSource(
        {
          plan: UserPlan.FREEMIUM,
          is_beta_user: false,
          beta_access_until: future,
        },
        noSubscriptions,
        now,
      ).planSource,
    ).toBe(PlanSource.FREE);
  });

  describe('granted (users.plan = premium without a paid subscription or active beta)', () => {
    it('is granted', () => {
      expect(
        resolvePlanSource(
          {
            plan: UserPlan.PREMIUM,
            is_beta_user: false,
            beta_access_until: null,
          },
          noSubscriptions,
          now,
        ),
      ).toEqual({
        planSource: PlanSource.GRANTED,
        betaEndsOn: null,
        betaEndedOn: null,
      });
    });

    it('active beta wins over granted', () => {
      expect(
        resolvePlanSource(
          {
            plan: UserPlan.PREMIUM,
            is_beta_user: true,
            beta_access_until: future,
          },
          noSubscriptions,
          now,
        ).planSource,
      ).toBe(PlanSource.BETA);
    });

    it('a paid subscription wins over granted', () => {
      expect(
        resolvePlanSource(
          {
            plan: UserPlan.PREMIUM,
            is_beta_user: false,
            beta_access_until: null,
          },
          paidSubscription,
          now,
        ).planSource,
      ).toBe(PlanSource.SUBSCRIPTION);
    });

    it('granted after beta ended: granted, no "beta ended" notice', () => {
      expect(
        resolvePlanSource(
          {
            plan: UserPlan.PREMIUM,
            is_beta_user: true,
            beta_access_until: past,
          },
          noSubscriptions,
          now,
        ),
      ).toEqual({
        planSource: PlanSource.GRANTED,
        betaEndsOn: null,
        betaEndedOn: null,
      });
    });

    it('premium with only past subscription rows is free, not granted (downgrade pending)', () => {
      expect(
        resolvePlanSource(
          {
            plan: UserPlan.PREMIUM,
            is_beta_user: false,
            beta_access_until: null,
          },
          pastSubscriptionOnly,
          now,
        ),
      ).toEqual({
        planSource: PlanSource.FREE,
        betaEndsOn: null,
        betaEndedOn: null,
      });
    });

    it('premium with only past rows and an ended beta: free with betaEndedOn', () => {
      expect(
        resolvePlanSource(
          {
            plan: UserPlan.PREMIUM,
            is_beta_user: true,
            beta_access_until: past,
          },
          pastSubscriptionOnly,
          now,
        ),
      ).toEqual({
        planSource: PlanSource.FREE,
        betaEndsOn: null,
        betaEndedOn: past,
      });
    });
  });
});
