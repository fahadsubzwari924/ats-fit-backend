/**
 * Server-Sent Events routes. One list for the three places that must agree:
 * `JwtStrategy` and `UserContextMiddleware` accept `?access_token=` only on
 * these (EventSource cannot send an Authorization header; URL tokens leak
 * into logs, so no other route takes one), and `ResponseInterceptor` leaves
 * their messages unwrapped so the `event:` name reaches the browser.
 */
export const SSE_PATHS: readonly RegExp[] = [
  /\/batch\/v2\/[^/]+\/events$/,
  /\/resume-tailoring\/runs\/events$/,
];

/** True when the path (query string ignored) is an SSE route. */
export function isSsePath(url: string): boolean {
  const path = url.split('?')[0];
  return SSE_PATHS.some((pattern) => pattern.test(path));
}
