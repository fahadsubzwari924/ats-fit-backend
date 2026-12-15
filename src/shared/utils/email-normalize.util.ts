import { FindOperator, Raw } from 'typeorm';

/**
 * Email addresses are case-insensitive identities in this system.
 * New input is stored trimmed and lower-cased; lookups compare against
 * LOWER(column) so legacy mixed-case rows still match.
 */
export function normalizeEmail(email: string): string {
  return email.toLowerCase().trim();
}

/**
 * class-transformer friendly variant: normalizes strings and passes any
 * other value through untouched so class-validator can reject it.
 */
export function normalizeEmailInput(value: unknown): unknown {
  return typeof value === 'string' ? normalizeEmail(value) : value;
}

/**
 * `where` operator matching an email column case-insensitively, e.g.
 * `findOne({ where: { email: matchesEmailIgnoringCase(input) } })`.
 * Exact comparison (no LIKE), so `%` and `_` in addresses are literal.
 */
export function matchesEmailIgnoringCase(email: string): FindOperator<string> {
  // TypeORM types Raw() as FindOperator<any>; the column it targets is text.
  return Raw((column) => `LOWER(${column}) = :normalizedEmail`, {
    normalizedEmail: normalizeEmail(email),
  }) as FindOperator<string>;
}
