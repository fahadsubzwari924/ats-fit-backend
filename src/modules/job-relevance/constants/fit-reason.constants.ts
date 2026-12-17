import type { JobRelevanceDimensions } from '../interfaces/job-relevance.interface';

type DimensionName = keyof JobRelevanceDimensions;
type DimensionReasons = Readonly<Record<DimensionName, string>>;

/** Longest reason kept from the model (matches the tool schema). */
export const FIT_REASON_MAX_LENGTH = 160;

/**
 * Fixed wording for the keyword shortcut, which never asks the model: it only
 * measures keyword overlap, so role and seniority say so plainly.
 */
export const KEYWORD_FAST_PATH_REASONS: Readonly<{
  strongOverlap: DimensionReasons;
  weakOverlap: DimensionReasons;
}> = {
  strongOverlap: {
    techStack: 'Most of the skills this job names appear in your resume.',
    roleType: 'Judged from keyword overlap only, not a full role check.',
    experienceLevel:
      'Judged from keyword overlap only, not a full seniority check.',
  },
  weakOverlap: {
    techStack: 'Few of the skills this job names appear in your resume.',
    roleType: 'Judged from keyword overlap only, not a full role check.',
    experienceLevel:
      'Judged from keyword overlap only, not a full seniority check.',
  },
};

/** Shown when the model answered without a reason for a dimension. */
export const MISSING_FIT_REASON = 'No reason was given for this part.';

/** Shown when the fit model failed and the score is a placeholder. */
export const UNSCORED_FIT_REASON = 'This part could not be checked right now.';
