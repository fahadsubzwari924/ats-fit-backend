import { ScoreBand } from '../enums/score-band.enum';
import {
  SCORE_BAND_LABELS,
  SCORE_BAND_THRESHOLDS,
} from '../constants/score-band.constants';
import type { ScoreBandInfo } from '../interfaces/score-band.interface';

/**
 * The one place a score becomes a band. The score is rounded first, so the
 * band always agrees with the whole number the client shows (64.6 → 65 → Good).
 */
export function scoreBandOf(score: number): ScoreBand {
  const wholeScore = Math.round(score);
  if (wholeScore >= SCORE_BAND_THRESHOLDS.STRONG_MIN) return ScoreBand.STRONG;
  if (wholeScore >= SCORE_BAND_THRESHOLDS.GOOD_MIN) return ScoreBand.GOOD;
  return ScoreBand.NOT_RECOMMENDED;
}

export function describeBand(band: ScoreBand): ScoreBandInfo {
  return { band, bandLabel: SCORE_BAND_LABELS[band] };
}

export function describeScoreBand(score: number): ScoreBandInfo {
  return describeBand(scoreBandOf(score));
}
