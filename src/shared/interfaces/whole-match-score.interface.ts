import type { ScoreBandInfo } from './score-band.interface';

/**
 * A generation's match score in whole points, rounded once:
 * `delta = after − before` of the rounded values, so the three numbers the
 * client shows always add up. `before` / `delta` are null for generations
 * saved without a before score.
 */
export interface WholeMatchScore extends ScoreBandInfo {
  before: number | null;
  after: number;
  delta: number | null;
}
