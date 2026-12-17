import { ScoreBand } from '../../../shared/enums/score-band.enum';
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
 * Engines whose score is a placeholder (the model failed or timed out): they
 * get no band and never trigger the low-fit warning, as before.
 */
export const UNSCORED_FIT_ENGINES: ReadonlySet<string> = new Set([
  JobRelevanceEngine.FALLBACK,
  JobRelevanceEngine.TIMEOUT,
]);
