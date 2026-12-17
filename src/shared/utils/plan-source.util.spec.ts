import { PlanSource } from '../enums/plan-source.enum';
import { resolvePlanSource } from './plan-source.util';

describe('resolvePlanSource', () => {
  const now = new Date('2026-12-17T12:00:00Z');
  const future = new Date('2027-01-31T00:00:00Z');
  const past = new Date('2026-11-30T00:00:00Z');

  it('active beta without a paid subscription is beta until beta_access_until', () => {
    expect(
      resolvePlanSource(
        { is_beta_user: true, beta_access_until: future },
        false,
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
        { is_beta_user: true, beta_access_until: future },
        true,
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
        { is_beta_user: true, beta_access_until: past },
        false,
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
        { is_beta_user: false, beta_access_until: null },
        false,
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
        { is_beta_user: false, beta_access_until: future },
        false,
        now,
      ).planSource,
    ).toBe(PlanSource.FREE);
  });
});
