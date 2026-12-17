/** One JSON log line for a failed run step; keys are stable for log search. */
export function toRunErrorLog(
  event: string,
  error: unknown,
  context: Record<string, unknown>,
): string {
  return JSON.stringify({
    event,
    ...context,
    errorName: error instanceof Error ? error.name : 'Unknown',
    errorMessage:
      error instanceof Error ? error.message : JSON.stringify(error ?? null),
  });
}
