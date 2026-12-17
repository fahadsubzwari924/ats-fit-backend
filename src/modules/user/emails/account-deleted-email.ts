import { greetingName } from '../../../shared/utils/greeting-name.util';
import { escapeHtml } from '../../../shared/utils/html-escape.util';
import {
  buildPlainEmailHtml,
  plainEmailParagraphs,
} from '../../../shared/emails/plain-email-layout';
import { AccountDeletedEmailContent } from '../interfaces/user-erasure.interface';

const EMAIL_DATE_FORMAT: Intl.DateTimeFormatOptions = {
  month: 'short',
  day: 'numeric',
  year: 'numeric',
  timeZone: 'UTC',
};

const ACCOUNT_DELETED_HEADING = 'Your account is deleted';

/** Inline HTML for the one email sent when an account is deleted. */
export function buildAccountDeletedEmailHtml(
  content: AccountDeletedEmailContent,
): string {
  const paragraphs = [
    `Hi ${escapeHtml(greetingName(content.fullName))},`,
    `We deleted your Tairly account on ${formatEmailDate(content.deletedOn)}, as you asked. Your resumes, tailored resumes, cover letters and job applications are gone for good. We can't bring them back.`,
    ...(content.forfeitedProEndsOn
      ? [
          `Your cancelled Pro would have run until ${formatEmailDate(content.forfeitedProEndsOn)}. Those days ended with your account.`,
        ]
      : []),
    'We keep your payment records, without your name or email. Copies in our backups are removed as those backups expire.',
    "If you didn't ask for this, reply to this email. You can sign up again any time.",
  ];

  return buildPlainEmailHtml({
    heading: ACCOUNT_DELETED_HEADING,
    bodyHtml: plainEmailParagraphs(paragraphs),
  });
}

function formatEmailDate(date: Date): string {
  return new Date(date).toLocaleDateString('en-US', EMAIL_DATE_FORMAT);
}
