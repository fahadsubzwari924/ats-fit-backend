/**
 * An email address safe for logs: first letter and domain only
 * (`fahad@tairly.com` → `f***@tairly.com`). Anything without an `@` is
 * fully masked.
 */
export function maskEmailForLog(email: string | null | undefined): string {
  const trimmed = typeof email === 'string' ? email.trim() : '';
  const at = trimmed.lastIndexOf('@');
  if (at < 1) return '***';
  return `${trimmed[0]}***${trimmed.slice(at)}`;
}
