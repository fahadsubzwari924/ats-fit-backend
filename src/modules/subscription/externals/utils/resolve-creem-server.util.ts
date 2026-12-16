/**
 * Resolve Creem Server
 *
 * Creem serves test mode and live mode from different hosts, and a key only
 * works on its own host: a test key (`creem_test_...`) sent to the live host
 * gets 401 "Invalid API Key". The key itself says which mode it belongs to,
 * so the host is picked from the key rather than from NODE_ENV. That lets
 * production run on a test key until live payments are switched on.
 */
export type CreemServer = 'prod' | 'test';

const TEST_KEY_PREFIX = 'creem_test_';

export function resolveCreemServer(apiKey: string): CreemServer {
  return apiKey.trim().startsWith(TEST_KEY_PREFIX) ? 'test' : 'prod';
}
