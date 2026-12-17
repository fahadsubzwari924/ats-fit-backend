import type { JobRelevanceVerdict } from '../enums/job-relevance-verdict.enum';
import type { JobRelevanceEngine } from '../enums/job-relevance-engine.enum';
import type { JobRelevanceDimensionLabel } from '../enums/job-relevance-dimension-label.enum';
import type { JobRelevanceSkipReason } from '../enums/job-relevance-skip-reason.enum';
import type { ScoreBand } from '../../../shared/enums/score-band.enum';

export interface JobRelevanceDimension {
  /** Integer in range [0, 100] */
  score: number;
  label: JobRelevanceDimensionLabel;
  /**
   * One short sentence on why this dimension scored as it did (J7). From the
   * fit model, fixed wording for the keyword shortcut; absent on results
   * cached or saved before it existed.
   */
  reason?: string;
}

export interface JobRelevanceDimensions {
  techStack: JobRelevanceDimension;
  roleType: JobRelevanceDimension;
  experienceLevel: JobRelevanceDimension;
}

/**
 * Per-mandatory-technology analysis emitted by the LLM. Forced by the tool
 * schema (`minItems: 1`) so the model cannot skip enumeration — `gaps` is
 * then derived authoritatively server-side from this list (filter where
 * `presentInProfile === false`).
 *
 * Persisted into `resume_generations.pre_generation_relevance` JSONB for
 * post-hoc audit ("what did Haiku think was mandatory for this JD?").
 */
export interface MandatoryTechAnalysis {
  /** Technology name as it appears in the JD (e.g. ".NET / ASP.NET Core"). */
  name: string;
  /** True when the candidate profile demonstrably mentions this technology. */
  presentInProfile: boolean;
  /** Optional rationale — where in the profile it was found, or why missing. */
  evidence?: string;
}

/**
 * One missing requirement (J7). Every entry comes from the model's list of
 * must-have technologies, so `mustHave` is true; `inProfile` is false because
 * the fit check reads the whole profile (a must-have it finds is not a gap).
 */
export interface FitGap {
  name: string;
  mustHave: boolean;
  /**
   * Always false for now: the fit check only reports must-haves it did not
   * find in the profile. Kept so the client can show partial matches later.
   */
  inProfile: boolean;
}

export interface JobRelevanceResult {
  /** Weighted composite score, integer in range [0, 100] */
  score: number;
  /**
   * Kept for the current frontend: derived from `band` (Not recommended →
   * low, Good → medium, Strong → high). Unchanged for results without a band
   * (unavailable, or the model failed).
   */
  verdict: JobRelevanceVerdict;
  /**
   * Strong / Good / Not recommended from the shared score-band function;
   * null when there is no real score (unavailable, or the model failed).
   * Absent only on raw results before `withFitBand` runs.
   */
  band?: ScoreBand | null;
  bandLabel?: string | null;
  dimensions: JobRelevanceDimensions;
  /** Missing must-haves as names (max 4); read by the current frontend. */
  gaps: string[];
  /** The same gaps as objects (J7). */
  gapDetails?: FitGap[];
  strengths: string[];
  /**
   * Structured enumeration of every mandatory technology the LLM identified
   * in the JD, marked present/missing. Server derives `gaps` from this when
   * available; field is optional for fallback / fast-path / legacy entries.
   */
  mandatoryTechs?: MandatoryTechAnalysis[];
  /**
   * Job title as written in the job description, read by the same LLM
   * call. Empty string when not stated or unsure; absent on fallback /
   * fast-path / skipped / pre-v7 results.
   */
  jobPosition?: string;
  /** Hiring company as written in the job description; same rules. */
  companyName?: string;
  engine: JobRelevanceEngine;
  model: string | null;
  latencyMs: number;
  cacheKey: string | null;
  computedAt: string;
  acknowledgedLowFit: boolean;
  /**
   * Populated only when `verdict === UNAVAILABLE` (i.e. the scoring pipeline
   * was bypassed). Tells the frontend WHY scoring was skipped so it can show
   * targeted guidance — "upload a resume first" vs "feature unavailable" —
   * rather than rendering a misleading score.
   */
  unavailableReason?: JobRelevanceSkipReason;
  /**
   * Per-request quota fields, set only for signed-in callers once the limit
   * was checked. Never stored in the shared cache.
   * `fitCheckUsed` is true only when this request consumed a fit check
   * (an LLM score); cache hits and the keyword shortcut are free.
   */
  fitCheckUsed?: boolean;
  /** Fit checks left this month after this request. */
  fitChecksRemaining?: number;
}
