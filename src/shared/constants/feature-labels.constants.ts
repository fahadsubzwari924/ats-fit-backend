import { FeatureType } from '../../database/entities/usage-tracking.entity';

/** Human labels for each metered feature, as shown in the credits meter. */
export const FEATURE_LABELS: Readonly<Record<FeatureType, string>> = {
  [FeatureType.RESUME_GENERATION]: 'Tailored resumes',
  [FeatureType.COVER_LETTER]: 'Cover letters',
  [FeatureType.JOB_RELEVANCE_SCORE]: 'Fit checks',
  [FeatureType.RESUME_BATCH_GENERATION]: 'Batch runs',
  [FeatureType.JOB_APPLICATION_TRACKING]: 'Job tracking',
};
