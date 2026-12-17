import { ScoreBand } from '../enums/score-band.enum';
import { toWholeMatchScore } from './whole-match-score.util';

describe('toWholeMatchScore', () => {
  it('rounds once and takes delta from the rounded numbers', () => {
    expect(toWholeMatchScore(62.4, 79.6)).toEqual({
      before: 62,
      after: 80,
      delta: 18,
      band: ScoreBand.STRONG,
      bandLabel: 'Strong',
    });
  });

  it('bands on the after score: 64/65 and 79/80', () => {
    expect(toWholeMatchScore(10, 64)?.band).toBe(ScoreBand.NOT_RECOMMENDED);
    expect(toWholeMatchScore(10, 65)?.band).toBe(ScoreBand.GOOD);
    expect(toWholeMatchScore(10, 79)?.band).toBe(ScoreBand.GOOD);
    expect(toWholeMatchScore(10, 80)?.band).toBe(ScoreBand.STRONG);
  });

  it('keeps after when before is missing', () => {
    expect(toWholeMatchScore(null, 70.2)).toEqual({
      before: null,
      after: 70,
      delta: null,
      band: ScoreBand.GOOD,
      bandLabel: 'Good',
    });
  });

  it('is null without an after score', () => {
    expect(toWholeMatchScore(50, null)).toBeNull();
  });
});
