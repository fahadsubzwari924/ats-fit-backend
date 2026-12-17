import {
  FIT_REASON_MAX_LENGTH,
  MISSING_FIT_REASON,
} from '../constants/fit-reason.constants';

/** The model's one-sentence reason, trimmed and capped; fixed text when missing. */
export function parseDimensionReason(raw: unknown): string {
  const reason = typeof raw === 'string' ? raw.replace(/\s+/g, ' ').trim() : '';
  if (!reason) return MISSING_FIT_REASON;
  return reason.slice(0, FIT_REASON_MAX_LENGTH);
}
