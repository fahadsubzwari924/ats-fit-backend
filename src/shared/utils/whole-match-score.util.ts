import type { WholeMatchScore } from '../interfaces/whole-match-score.interface';
import { describeScoreBand } from './score-band.util';

/** Rounds once, then derives delta and the band (of `after`); null without an after score. */
export function toWholeMatchScore(
  before: number | null | undefined,
  after: number | null | undefined,
): WholeMatchScore | null {
  if (after === null || after === undefined) return null;
  const wholeAfter = Math.round(after);
  const wholeBefore =
    before === null || before === undefined ? null : Math.round(before);
  return {
    before: wholeBefore,
    after: wholeAfter,
    delta: wholeBefore === null ? null : wholeAfter - wholeBefore,
    ...describeScoreBand(wholeAfter),
  };
}
