/** Every string inside a JSON value (a tailored resume), one per line. */
export function collectResumeStrings(value: unknown): string[] {
  if (typeof value === 'string') return [value];
  if (typeof value === 'number') return [String(value)];
  if (Array.isArray(value)) return value.flatMap(collectResumeStrings);
  if (value && typeof value === 'object') {
    return Object.values(value).flatMap(collectResumeStrings);
  }
  return [];
}
