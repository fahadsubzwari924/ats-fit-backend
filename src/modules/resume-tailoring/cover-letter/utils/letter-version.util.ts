/**
 * The version a PATCH edited: `version` in the body, else the If-Match
 * header (`3`, `"3"` or `W/"3"`). Null when neither holds a whole number.
 */
export function readLetterVersion(
  bodyVersion: number | undefined,
  ifMatch: string | undefined,
): number | null {
  if (bodyVersion !== undefined) return bodyVersion;
  const raw = ifMatch?.trim().replace(/^W\//i, '').replace(/"/g, '') ?? '';
  if (!/^\d+$/.test(raw)) return null;
  const version = Number(raw);
  return version > 0 ? version : null;
}

/** The ETag of a letter version, as GET / PATCH send it. */
export function letterEtag(version: number): string {
  return `"${version}"`;
}
