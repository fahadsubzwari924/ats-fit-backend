/** Downloads of a user's own resume files (private bucket, presigned GET). */
export const RESUME_DOWNLOAD = {
  /** How long a download link works. Short: the link is a bearer credential. */
  URL_TTL_SECONDS: 5 * 60,
} as const;
