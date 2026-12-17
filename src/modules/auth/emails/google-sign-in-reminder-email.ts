import {
  buildPlainEmailHtml,
  plainEmailParagraphs,
} from '../../../shared/emails/plain-email-layout';
import { PLAIN_EMAIL_STYLES } from '../../../shared/constants/plain-email-styles.constants';
import { escapeHtml } from '../../../shared/utils/html-escape.util';
import { greetingName } from '../../../shared/utils/greeting-name.util';
import { GOOGLE_SIGN_IN_REMINDER } from '../constants/password-reset.constants';

/**
 * Sent instead of a reset link when a Google-only account asks for one:
 * it has no password, so it says to sign in with Google (TODO 14).
 */
export function buildGoogleSignInReminderHtml(
  fullName: string | null,
  signInUrl: string,
): string {
  const link = `<a href="${escapeHtml(signInUrl)}" style="${PLAIN_EMAIL_STYLES.LINK}">Continue with Google</a>`;
  return buildPlainEmailHtml({
    heading: GOOGLE_SIGN_IN_REMINDER.HEADING,
    bodyHtml: plainEmailParagraphs([
      `Hi ${escapeHtml(greetingName(fullName))},`,
      'Someone asked to reset the password of your Tairly account. Your account signs in with Google, so it has no password to reset.',
      `To get in, open the sign-in page and choose ${link}, with this email address.`,
      "If you didn't ask for this, you can ignore this email. Nothing has changed.",
    ]),
  });
}
