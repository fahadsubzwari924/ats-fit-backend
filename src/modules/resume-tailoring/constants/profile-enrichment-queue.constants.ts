import { JobStatus } from 'bull';

/** Bull job id shared by all enrichment requests of one user (dedupe key). */
export const profileEnrichmentJobId = (userId: string): string =>
  `enrich_profile:${userId}`;

/** States in which an enrichment job still counts as queued or running. */
export const PENDING_ENRICHMENT_JOB_STATES: ReadonlyArray<JobStatus | 'stuck'> =
  ['waiting', 'delayed', 'active', 'paused'];
