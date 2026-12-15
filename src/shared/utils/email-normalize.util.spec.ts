import {
  matchesEmailIgnoringCase,
  normalizeEmail,
  normalizeEmailInput,
} from './email-normalize.util';

describe('email-normalize.util', () => {
  describe('normalizeEmail', () => {
    it('trims and lower-cases an address', () => {
      expect(normalizeEmail('  Alex@X.com ')).toBe('alex@x.com');
    });
  });

  describe('normalizeEmailInput', () => {
    it('normalizes strings and leaves other values for the validator', () => {
      expect(normalizeEmailInput(' ALEX@x.COM')).toBe('alex@x.com');
      expect(normalizeEmailInput(undefined)).toBeUndefined();
      expect(normalizeEmailInput(42)).toBe(42);
    });
  });

  describe('matchesEmailIgnoringCase', () => {
    it('compares LOWER(column) to the normalized address', () => {
      const operator = matchesEmailIgnoringCase(' ALEX@x.com ');

      expect(operator.type).toBe('raw');
      expect(operator.getSql?.('"User"."email"')).toBe(
        'LOWER("User"."email") = :normalizedEmail',
      );
      expect(operator.objectLiteralParameters).toEqual({
        normalizedEmail: 'alex@x.com',
      });
    });
  });
});
