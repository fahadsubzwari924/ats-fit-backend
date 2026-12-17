/** Used in "Hi {name}" greetings when the account has no name. */
export const NEUTRAL_GREETING_NAME = 'there';

/**
 * The account name, trimmed, or `undefined` when it's missing or blank
 * (names are optional at signup). Use for recipient display names and for
 * templates that carry their own fallback.
 */
export function displayNameOrUndefined(
  fullName: string | null | undefined,
): string | undefined {
  const trimmed = typeof fullName === 'string' ? fullName.trim() : '';
  return trimmed || undefined;
}

/**
 * The name to put after "Hi" in an email: the account name, or "there" when
 * it's missing or blank, so a greeting reads "Hi there", never "Hi null".
 */
export function greetingName(fullName: string | null | undefined): string {
  return displayNameOrUndefined(fullName) ?? NEUTRAL_GREETING_NAME;
}
