import { ScoreBand } from '../../../shared/enums/score-band.enum';
import type { ScoreBandInfo } from '../../../shared/interfaces/score-band.interface';
import {
  describeBand,
  describeScoreBand,
} from '../../../shared/utils/score-band.util';
import { JobRelevanceDimensionLabel } from '../enums/job-relevance-dimension-label.enum';
import { JobRelevanceVerdict } from '../enums/job-relevance-verdict.enum';
import {
  UNSCORED_FIT_ENGINES,
  VERDICT_BY_BAND,
} from '../constants/fit-band.constants';
import type { FitBandSource } from '../interfaces/fit-band-source.interface';
import type {
  FitGap,
  JobRelevanceResult,
} from '../interfaces/job-relevance.interface';

/**
 * The one place a fit result gets its band (J7):
 * - no band when there is no real score (unavailable, model failed);
 * - Not recommended when the tech stack is a Mismatch, whatever the score
 *   (the hard-requirement rule that used to force verdict "low");
 * - otherwise the shared score band: Strong 80+, Good 65–79, else Not recommended.
 */
export function resolveFitBand(fit: FitBandSource): ScoreBandInfo | null {
  if (fit.verdict === JobRelevanceVerdict.UNAVAILABLE) return null;
  if (fit.engine && UNSCORED_FIT_ENGINES.has(fit.engine)) return null;
  if (fit.techStackLabel === JobRelevanceDimensionLabel.MISMATCH) {
    return describeBand(ScoreBand.NOT_RECOMMENDED);
  }
  return describeScoreBand(fit.score);
}

export function fitBandSourceOf(result: JobRelevanceResult): FitBandSource {
  return {
    score: result.score,
    verdict: result.verdict,
    engine: result.engine,
    techStackLabel: result.dimensions?.techStack?.label ?? null,
  };
}

/** The "tailor anyway?" warning: the fit is in the Not recommended band. */
export function isLowFit(result: JobRelevanceResult): boolean {
  return (
    resolveFitBand(fitBandSourceOf(result))?.band === ScoreBand.NOT_RECOMMENDED
  );
}

function gapDetailsOf(result: JobRelevanceResult): FitGap[] {
  return (result.mandatoryTechs ?? [])
    .filter((tech) => !tech.presentInProfile)
    .map((tech) => ({ name: tech.name, mustHave: true, inProfile: false }));
}

/**
 * Adds `band` / `bandLabel` / `gapDetails` and sets the legacy `verdict`
 * from the band. Safe on stored or cached results of any age.
 */
export function withFitBand(result: JobRelevanceResult): JobRelevanceResult {
  const bandInfo = resolveFitBand(fitBandSourceOf(result));
  return {
    ...result,
    verdict: bandInfo ? VERDICT_BY_BAND[bandInfo.band] : result.verdict,
    band: bandInfo?.band ?? null,
    bandLabel: bandInfo?.bandLabel ?? null,
    gapDetails: gapDetailsOf(result),
  };
}
