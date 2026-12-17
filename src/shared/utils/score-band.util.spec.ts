import { ScoreBand } from '../enums/score-band.enum';
import { describeScoreBand, scoreBandOf } from './score-band.util';

describe('scoreBandOf', () => {
  it.each([
    [0, ScoreBand.NOT_RECOMMENDED],
    [64, ScoreBand.NOT_RECOMMENDED],
    [65, ScoreBand.GOOD],
    [79, ScoreBand.GOOD],
    [80, ScoreBand.STRONG],
    [100, ScoreBand.STRONG],
  ])('%i → %s', (score, band) => {
    expect(scoreBandOf(score)).toBe(band);
  });

  it('rounds before banding so the band matches the shown number', () => {
    expect(scoreBandOf(64.4)).toBe(ScoreBand.NOT_RECOMMENDED);
    expect(scoreBandOf(64.5)).toBe(ScoreBand.GOOD);
    expect(scoreBandOf(79.5)).toBe(ScoreBand.STRONG);
  });
});

describe('describeScoreBand', () => {
  it('adds the display label', () => {
    expect(describeScoreBand(64)).toEqual({
      band: ScoreBand.NOT_RECOMMENDED,
      bandLabel: 'Not recommended',
    });
    expect(describeScoreBand(65)).toEqual({
      band: ScoreBand.GOOD,
      bandLabel: 'Good',
    });
    expect(describeScoreBand(80)).toEqual({
      band: ScoreBand.STRONG,
      bandLabel: 'Strong',
    });
  });
});
