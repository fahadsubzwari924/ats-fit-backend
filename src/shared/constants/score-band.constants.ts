import { ScoreBand } from '../enums/score-band.enum';

/** Strong 80+, Good 65–79, Not recommended below 65 (whole points). */
export const SCORE_BAND_THRESHOLDS = {
  STRONG_MIN: 80,
  GOOD_MIN: 65,
} as const;

/** Display text for each band; the client shows it as-is. */
export const SCORE_BAND_LABELS: Readonly<Record<ScoreBand, string>> = {
  [ScoreBand.STRONG]: 'Strong',
  [ScoreBand.GOOD]: 'Good',
  [ScoreBand.NOT_RECOMMENDED]: 'Not recommended',
};
