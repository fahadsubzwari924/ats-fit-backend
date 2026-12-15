/**
 * Everything a cached fit result depends on besides the job description.
 * A result is only reusable by the same user, for the same resume extract,
 * at the same enriched-profile version.
 */
export interface JobRelevanceCacheScope {
  userId: string | null;
  extractId: string | null;
  profileVersion: number;
}
