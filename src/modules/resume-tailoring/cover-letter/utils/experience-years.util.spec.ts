import { experienceYears, toMonthIndex } from './experience-years.util';

const now = new Date('2026-12-18T00:00:00Z');

describe('experienceYears', () => {
  it('adds roles, counts overlaps once and leaves gaps out', () => {
    expect(
      experienceYears(
        [
          { startDate: '2018-01', endDate: '2020-12' }, // 3 years
          { startDate: '2020-06', endDate: '2021-12' }, // overlaps: +1 year
          { startDate: '2023-01', endDate: 'Present' }, // 4 years
        ],
        now,
      ),
    ).toBe(8);
  });

  it('reads named months, MM/YYYY and year-only dates', () => {
    expect(toMonthIndex('March 2021', false, now)).toBe(2021 * 12 + 2);
    expect(toMonthIndex('Sep. 2019', false, now)).toBe(2019 * 12 + 8);
    expect(toMonthIndex('03/2021', false, now)).toBe(2021 * 12 + 2);
    expect(toMonthIndex('2020', false, now)).toBe(2020 * 12);
    expect(toMonthIndex('2020', true, now)).toBe(2020 * 12 + 11);
    expect(toMonthIndex('Current', true, now)).toBe(2026 * 12 + 11);
  });

  it('counts a role without an end date until now', () => {
    expect(experienceYears([{ startDate: '2024-12' }], now)).toBe(2.1);
  });

  it('is null when no role has a readable start', () => {
    expect(experienceYears([{ startDate: '', endDate: '2020' }], now)).toBe(
      null,
    );
    expect(experienceYears([], now)).toBe(null);
  });
});
