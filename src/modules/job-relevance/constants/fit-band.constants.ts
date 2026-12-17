import { ScoreBand } from '../../../shared/enums/score-band.enum';
import { SCORE_BAND_THRESHOLDS } from '../../../shared/constants/score-band.constants';
import { JobRelevanceEngine } from '../enums/job-relevance-engine.enum';
import { JobRelevanceVerdict } from '../enums/job-relevance-verdict.enum';

/** The legacy verdict each band maps to (kept for the current frontend). */
export const VERDICT_BY_BAND: Readonly<Record<ScoreBand, JobRelevanceVerdict>> =
  {
    [ScoreBand.STRONG]: JobRelevanceVerdict.HIGH,
    [ScoreBand.GOOD]: JobRelevanceVerdict.MEDIUM,
    [ScoreBand.NOT_RECOMMENDED]: JobRelevanceVerdict.LOW,
  };

/**
 * Highest score a fit with a tech-stack Mismatch may show, so the number and
 * the band agree ("64 · Not recommended"): just under the Good band.
 */
export const MISMATCH_FIT_SCORE_CAP = SCORE_BAND_THRESHOLDS.GOOD_MIN - 1;

/**
 * Engines whose score is a placeholder (the model failed or timed out): they
 * get no band and never trigger the low-fit warning, as before.
 */
export const UNSCORED_FIT_ENGINES: ReadonlySet<string> = new Set([
  JobRelevanceEngine.FALLBACK,
  JobRelevanceEngine.TIMEOUT,
]);
