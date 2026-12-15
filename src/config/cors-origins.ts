export const DEFAULT_CORS_ORIGIN = 'http://localhost:4200';

/** One or more exact origins, separated by commas. No wildcard, path or trailing slash. */
export const CORS_ORIGIN_PATTERN =
  /^https?:\/\/[^\s,/*]+(\s*,\s*https?:\/\/[^\s,/*]+)*$/;

export function parseCorsOrigins(
  corsOrigin: string = DEFAULT_CORS_ORIGIN,
): string[] {
  return corsOrigin.split(',').map((origin) => origin.trim());
}
