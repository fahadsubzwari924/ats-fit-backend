import { ScoreBand } from '../../../shared/enums/score-band.enum';
import type { ScoreBandInfo } from '../../../shared/interfaces/score-band.interface';
import { describeScoreBand } from '../../../shared/utils/score-band.util';
import { JobRelevanceDimensionLabel } from '../enums/job-relevance-dimension-label.enum';
import { JobRelevanceVerdict } from '../enums/job-relevance-verdict.enum';
import {
  MISMATCH_FIT_SCORE_CAP,
  UNSCORED_FIT_ENGINES,
  VERDICT_BY_BAND,
} from '../constants/fit-band.constants';
import type { FitBandSource } from '../interfaces/fit-band-source.interface';
import type {
  FitGap,
  JobRelevanceResult,
} from '../interfaces/job-relevance.interface';

function isScored(fit: FitBandSource): boolean {
  if (fit.verdict === JobRelevanceVerdict.UNAVAILABLE) return false;
  return !(fit.engine && UNSCORED_FIT_ENGINES.has(fit.engine));
}

/**
 * The score a fit shows. A tech-stack Mismatch (the hard-requirement rule)
 * caps it at 64 so it reads "64 · Not recommended", never "90 · Not
 * recommended". Applied on read too, so fits stored before the cap agree.
 */
export function fitScoreOf(fit: FitBandSource): number {
  if (!isScored(fit)) return fit.score;
  return fit.techStackLabel === JobRelevanceDimensionLabel.MISMATCH
    ? Math.min(fit.score, MISMATCH_FIT_SCORE_CAP)
    : fit.score;
}

/**
 * The one place a fit result gets its band (J7):
 * - no band when there is no real score (unavailable, model failed);
 * - otherwise the shared score band of the shown score (`fitScoreOf`, so a
 *   Mismatch is always Not recommended): Strong 80+, Good 65–79, else
 *   Not recommended.
 */
export function resolveFitBand(fit: FitBandSource): ScoreBandInfo | null {
  if (!isScored(fit)) return null;
  return describeScoreBand(fitScoreOf(fit));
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
 * Caps the score (Mismatch), adds `band` / `bandLabel` / `gapDetails` and
 * sets the legacy `verdict` from the band. Safe on stored or cached results
 * of any age; applying it twice changes nothing.
 */
export function withFitBand(result: JobRelevanceResult): JobRelevanceResult {
  const source = fitBandSourceOf(result);
  const bandInfo = resolveFitBand(source);
  return {
    ...result,
    score: fitScoreOf(source),
    verdict: bandInfo ? VERDICT_BY_BAND[bandInfo.band] : result.verdict,
    band: bandInfo?.band ?? null,
    bandLabel: bandInfo?.bandLabel ?? null,
    gapDetails: gapDetailsOf(result),
  };
}
