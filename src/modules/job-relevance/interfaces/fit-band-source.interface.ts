import type { JobRelevanceVerdict } from '../enums/job-relevance-verdict.enum';
import type { JobRelevanceEngine } from '../enums/job-relevance-engine.enum';
import type { JobRelevanceDimensionLabel } from '../enums/job-relevance-dimension-label.enum';

/**
 * What decides a fit's band. A full result, a stored one, or a list row
 * (score + a few JSON fields) can all supply it.
 */
export interface FitBandSource {
  score: number;
  verdict: JobRelevanceVerdict | null;
  engine?: JobRelevanceEngine | null;
  techStackLabel?: JobRelevanceDimensionLabel | null;
}
