import type {
  BatchJobError,
  BatchJobErrorCategory,
} from '../../interfaces/batch-job-error.interface';

const ERROR_CATEGORIES: ReadonlySet<string> = new Set<BatchJobErrorCategory>([
  'AI_TRUNCATION',
  'AI_OVERLOAD',
  'AI_PARSING',
  'NETWORK',
  'LOW_FIT',
  'UNKNOWN',
]);

const isErrorCategory = (value: string): value is BatchJobErrorCategory =>
  ERROR_CATEGORIES.has(value);

function parseJsonEnvelope(trimmed: string): BatchJobError | undefined {
  if (!trimmed.startsWith('{')) return undefined;
  try {
    const parsed = JSON.parse(trimmed) as Partial<BatchJobError> | null;
    if (
      !parsed ||
      typeof parsed !== 'object' ||
      typeof parsed.category !== 'string' ||
      !isErrorCategory(parsed.category)
    ) {
      return undefined;
    }
    return {
      category: parsed.category,
      userMessage:
        typeof parsed.userMessage === 'string' ? parsed.userMessage : '',
      technicalDetail:
        typeof parsed.technicalDetail === 'string'
          ? parsed.technicalDetail
          : '',
      retryable:
        typeof parsed.retryable === 'boolean' ? parsed.retryable : true,
      occurredAt:
        typeof parsed.occurredAt === 'string' ? parsed.occurredAt : '',
    };
  } catch {
    return undefined;
  }
}

/**
 * Read-time shape detection for `batch_tailoring_jobs.error_message`.
 *
 * 1. `null` / empty → `undefined` (job hasn't failed).
 * 2. JSON-encoded `BatchJobError` envelope → parsed, category checked.
 * 3. Plain-string legacy rows (pre-envelope failures) → a retryable
 *    `UNKNOWN` envelope with the string as the user message.
 *
 * Migration-free: the DB column stays `text`, both shapes coexist forever.
 */
export function toBatchJobErrorEnvelope(
  rawErrorMessage: string | null,
  completedAt: Date | null,
): BatchJobError | undefined {
  const trimmed = rawErrorMessage?.trim();
  if (!trimmed) return undefined;
  return (
    parseJsonEnvelope(trimmed) ?? {
      category: 'UNKNOWN',
      userMessage: trimmed,
      technicalDetail: 'legacy-format',
      retryable: true,
      occurredAt: completedAt ? completedAt.toISOString() : '',
    }
  );
}
