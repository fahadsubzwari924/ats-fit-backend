import { ScoreBand } from '../../../shared/enums/score-band.enum';
import { JobRelevanceDimensionLabel } from '../enums/job-relevance-dimension-label.enum';
import { JobRelevanceEngine } from '../enums/job-relevance-engine.enum';
import { JobRelevanceVerdict } from '../enums/job-relevance-verdict.enum';
import type { JobRelevanceResult } from '../interfaces/job-relevance.interface';
import {
  fitBandSourceOf,
  isLowFit,
  resolveFitBand,
  withFitBand,
} from './fit-band.util';

function fit(overrides: Partial<JobRelevanceResult> = {}): JobRelevanceResult {
  const dim = { score: 70, label: JobRelevanceDimensionLabel.ALIGNED };
  return {
    score: 70,
    verdict: JobRelevanceVerdict.HIGH,
    dimensions: { techStack: dim, roleType: dim, experienceLevel: dim },
    gaps: [],
    strengths: [],
    engine: JobRelevanceEngine.LLM,
    model: 'm',
    latencyMs: 1,
    cacheKey: null,
    computedAt: '2026-12-17T00:00:00Z',
    acknowledgedLowFit: false,
    ...overrides,
  };
}

describe('resolveFitBand', () => {
  it.each([
    [64, ScoreBand.NOT_RECOMMENDED],
    [65, ScoreBand.GOOD],
    [79, ScoreBand.GOOD],
    [80, ScoreBand.STRONG],
  ])('score %i → %s', (score, band) => {
    expect(
      resolveFitBand({ score, verdict: JobRelevanceVerdict.MEDIUM })?.band,
    ).toBe(band);
  });

  it('has no band when the check was unavailable or the model failed', () => {
    expect(
      resolveFitBand({ score: 0, verdict: JobRelevanceVerdict.UNAVAILABLE }),
    ).toBeNull();
    expect(
      resolveFitBand({
        score: 50,
        verdict: JobRelevanceVerdict.MEDIUM,
        engine: JobRelevanceEngine.TIMEOUT,
      }),
    ).toBeNull();
  });
});

describe('isLowFit', () => {
  it('is the Not recommended band: 64 warns, 65 does not', () => {
    expect(isLowFit(fit({ score: 64 }))).toBe(true);
    expect(isLowFit(fit({ score: 65 }))).toBe(false);
  });

  it('warns on a tech-stack mismatch even with a Good score', () => {
    const mismatch = {
      score: 30,
      label: JobRelevanceDimensionLabel.MISMATCH,
    };
    const result = fit({ score: 72 });
    result.dimensions = { ...result.dimensions, techStack: mismatch };
    expect(isLowFit(result)).toBe(true);
  });

  it('never warns when the model failed (placeholder 50)', () => {
    expect(
      isLowFit(fit({ score: 50, engine: JobRelevanceEngine.FALLBACK })),
    ).toBe(false);
  });
});

function mismatchFit(score: number): JobRelevanceResult {
  const result = fit({ score });
  const techStack = { score: 30, label: JobRelevanceDimensionLabel.MISMATCH };
  result.dimensions = { ...result.dimensions, techStack };
  return result;
}

describe('tech-stack Mismatch cap', () => {
  it('90 + Mismatch → 64 · Not recommended', () => {
    expect(withFitBand(mismatchFit(90))).toMatchObject({
      score: 64,
      band: ScoreBand.NOT_RECOMMENDED,
      bandLabel: 'Not recommended',
      verdict: JobRelevanceVerdict.LOW,
    });
  });

  it('63 + Mismatch stays 63', () => {
    expect(withFitBand(mismatchFit(63)).score).toBe(63);
  });

  it('is applied on read to a stored, uncapped fit and is idempotent', () => {
    const once = withFitBand(mismatchFit(88));
    expect(withFitBand(once)).toEqual(once);
    expect(resolveFitBand(fitBandSourceOf(mismatchFit(88)))?.band).toBe(
      ScoreBand.NOT_RECOMMENDED,
    );
  });

  it('leaves the score alone without a Mismatch', () => {
    expect(withFitBand(fit({ score: 90 })).score).toBe(90);
  });
});

describe('withFitBand', () => {
  it('sets band, label and the legacy verdict from the band', () => {
    expect(withFitBand(fit({ score: 66 }))).toMatchObject({
      band: ScoreBand.GOOD,
      bandLabel: 'Good',
      verdict: JobRelevanceVerdict.MEDIUM,
    });
  });

  it('keeps the verdict of a result without a band', () => {
    const unavailable = withFitBand(
      fit({ score: 0, verdict: JobRelevanceVerdict.UNAVAILABLE }),
    );
    expect(unavailable.band).toBeNull();
    expect(unavailable.verdict).toBe(JobRelevanceVerdict.UNAVAILABLE);
  });

  it('lists missing must-haves as gap objects', () => {
    const result = withFitBand(
      fit({
        mandatoryTechs: [
          { name: 'Go', presentInProfile: false },
          { name: 'AWS', presentInProfile: true },
        ],
      }),
    );
    expect(result.gapDetails).toEqual([
      { name: 'Go', mustHave: true, inProfile: false },
    ]);
  });
});
