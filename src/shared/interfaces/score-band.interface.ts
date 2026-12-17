import type { ScoreBand } from '../enums/score-band.enum';

/** A score's band and the text shown for it. */
export interface ScoreBandInfo {
  band: ScoreBand;
  bandLabel: string;
}
