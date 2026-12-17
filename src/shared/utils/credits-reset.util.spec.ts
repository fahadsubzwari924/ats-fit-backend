import { nextCreditsResetDate } from './credits-reset.util';

describe('nextCreditsResetDate', () => {
  it('returns 00:00 UTC on the 1st of next month', () => {
    expect(
      nextCreditsResetDate(new Date('2026-12-17T12:00:00Z')).toISOString(),
    ).toBe('2027-01-01T00:00:00.000Z');
  });

  it('one millisecond before midnight on the 1st still points at that 1st', () => {
    expect(
      nextCreditsResetDate(new Date('2026-12-31T23:59:59.999Z')).toISOString(),
    ).toBe('2027-01-01T00:00:00.000Z');
  });

  it('exactly at midnight on the 1st moves to the following month', () => {
    expect(
      nextCreditsResetDate(new Date('2027-01-01T00:00:00.000Z')).toISOString(),
    ).toBe('2027-02-01T00:00:00.000Z');
  });
});
