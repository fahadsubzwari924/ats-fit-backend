/**
 * Field readers for raw Creem webhook bodies.
 *
 * Creem sends webhook JSON in snake_case (`last_transaction_id`,
 * `current_period_start_date`, `canceled_at`; see
 * https://docs.creem.io/code/webhooks). The SDK's typed entities are
 * camelCase, which is what this parser originally read, so on a real
 * delivery those fields were always missing. Every read tries the snake_case
 * key first and the camelCase key second (older fixtures and tests).
 */

function toCamelCase(snakeKey: string): string {
  return snakeKey.replace(/_([a-z])/g, (_, letter: string) =>
    letter.toUpperCase(),
  );
}

export function asRecord(value: unknown): Record<string, unknown> | undefined {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : undefined;
}

/** Reads `snakeKey`, falling back to its camelCase spelling. Own keys only. */
export function readCreemField(
  source: Record<string, unknown>,
  snakeKey: string,
): unknown {
  const camelKey = toCamelCase(snakeKey);
  if (Object.prototype.hasOwnProperty.call(source, snakeKey)) {
    return source[snakeKey];
  }
  if (Object.prototype.hasOwnProperty.call(source, camelKey)) {
    return source[camelKey];
  }
  return undefined;
}

/** A non-empty string field, snake_case first. */
export function readCreemString(
  source: Record<string, unknown>,
  snakeKey: string,
): string | undefined {
  const value = readCreemField(source, snakeKey);
  return typeof value === 'string' && value.length > 0 ? value : undefined;
}

/**
 * The checkout metadata we set (`user_id`, `plan_id`). Subscription events
 * carry it on `object.metadata`; refund and dispute events only on the
 * nested `object.subscription` / `object.checkout`.
 */
export function extractCreemMetadata(
  object: Record<string, unknown>,
): Record<string, unknown> {
  const candidates = [
    object.metadata,
    asRecord(object.subscription)?.metadata,
    asRecord(object.checkout)?.metadata,
  ];
  const metadata = candidates
    .map(asRecord)
    .find((candidate) => candidate && Object.keys(candidate).length > 0);
  return metadata ?? {};
}

/** Envelope `created_at` (epoch ms per Creem's docs, or an ISO string). */
export function parseCreemEventTime(value: unknown): Date | undefined {
  if (typeof value !== 'number' && typeof value !== 'string') return undefined;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? undefined : date;
}
