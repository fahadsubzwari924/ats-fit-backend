/**
 * Rows of a raw `UPDATE … RETURNING` query. On Postgres, TypeORM's
 * `query()` returns `[rows, affectedCount]` for an UPDATE (plain rows for a
 * SELECT), so reading `result[0]` as a row gives an array — truthy even when
 * nothing matched. Accepts both shapes.
 */
export function returningRows<T>(result: unknown): T[] {
  if (!Array.isArray(result)) return [];
  const isUpdateResult =
    result.length === 2 &&
    Array.isArray(result[0]) &&
    typeof result[1] === 'number';
  return (isUpdateResult ? result[0] : result) as T[];
}
