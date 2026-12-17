const MS_PER_SECOND = 1000;

/**
 * True when a token was issued before the password last changed, so it
 * must no longer work (TODO 11).
 *
 * `iat` has whole-second precision, so the change time is cut to its second:
 * a token issued in the same second as the change still works. That keeps a
 * sign-in right after a reset working; the price is that a token issued
 * earlier in that same second also survives, which is accepted.
 * A token without `iat` is rejected once the password has changed.
 */
export function isIssuedBeforePasswordChange(
  issuedAtSeconds: number | undefined,
  passwordChangedAt: Date | null,
): boolean {
  if (!passwordChangedAt) return false;
  if (issuedAtSeconds === undefined) return true;
  const changedAtSeconds = Math.floor(
    new Date(passwordChangedAt).getTime() / MS_PER_SECOND,
  );
  return issuedAtSeconds < changedAtSeconds;
}
