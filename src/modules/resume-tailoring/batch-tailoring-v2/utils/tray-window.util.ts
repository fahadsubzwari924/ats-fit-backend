import {
  TAILORING_RUN_TRAY_DEFAULT_SINCE,
  TAILORING_RUN_TRAY_MAX_SINCE_MS,
  TAILORING_RUN_TRAY_SINCE_PATTERN,
} from '../constants/tailoring-runs.constants';

const UNIT_MS: Readonly<Record<string, number>> = {
  m: 60_000,
  h: 60 * 60_000,
  d: 24 * 60 * 60_000,
};

/** `30m` / `24h` / `7d` → milliseconds, capped at 7 days. */
export function trayWindowMs(
  since: string = TAILORING_RUN_TRAY_DEFAULT_SINCE,
): number {
  const match = TAILORING_RUN_TRAY_SINCE_PATTERN.exec(since);
  if (!match) return trayWindowMs(TAILORING_RUN_TRAY_DEFAULT_SINCE);
  const [, amount, unit] = match;
  return Math.min(
    Number(amount) * UNIT_MS[unit],
    TAILORING_RUN_TRAY_MAX_SINCE_MS,
  );
}
