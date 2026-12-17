/**
 * A letter still "writing" after this long is treated as failed: the
 * request that started it died (deploy, crash). It can be written again,
 * and no credit was used, since credits are only recorded on success.
 * Longer than Claude's default timeout × retries (3 × 60 s + backoff).
 */
export const COVER_LETTER_WRITING_STALE_MS = 5 * 60 * 1000;

/** How long a written letter stays in the in-memory cache. */
export const COVER_LETTER_CACHE_TTL_MS = 6 * 60 * 60 * 1000;

/** Version of a freshly written letter; every saved edit adds one. */
export const COVER_LETTER_FIRST_VERSION = 1;

/** Header the client may send the version in instead of the body. */
export const COVER_LETTER_IF_MATCH_HEADER = 'if-match';

/** Edit limits (PATCH). */
export const COVER_LETTER_EDIT_LIMITS = {
  paragraphMaxLength: 2000,
  shortFieldMaxLength: 200,
  bodyMinParagraphs: 1,
  bodyMaxParagraphs: 8,
} as const;

export const COVER_LETTER_MESSAGES = {
  generationNotFound: 'Resume generation record not found',
  letterNotFound: 'Cover letter has not been written for this resume',
  tailorFirst:
    'Cover letter generation is only available for resumes generated after this feature was released. Please generate a new tailored resume first.',
  versionRequired:
    'Send the letter version you edited, as `version` in the body or an If-Match header',
  versionConflict:
    'The letter changed since you loaded it. Reload it and apply your edit again.',
  limitReached: 'You have used all your cover letters this month.',
} as const;
