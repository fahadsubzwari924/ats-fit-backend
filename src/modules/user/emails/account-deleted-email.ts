import { greetingName } from '../../../shared/utils/greeting-name.util';
import { AccountDeletedEmailContent } from '../interfaces/user-erasure.interface';

const EMAIL_DATE_FORMAT: Intl.DateTimeFormatOptions = {
  month: 'short',
  day: 'numeric',
  year: 'numeric',
  timeZone: 'UTC',
};

const PARAGRAPH_STYLE =
  'margin: 0 0 16px; font-size: 15px; line-height: 1.6; color: #334155;';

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

  return `
    <div style="font-family: Inter, sans-serif; max-width: 600px; margin: 0 auto; color: #0f172a;">
      <div style="background: #ffffff; border: 1px solid #e2e8f0; padding: 32px; border-radius: 12px;">
        <h1 style="margin: 0 0 24px; font-size: 20px; font-weight: 700;">Your account is deleted</h1>
        ${paragraphs.map((text) => `<p style="${PARAGRAPH_STYLE}">${text}</p>`).join('\n        ')}
        <p style="margin: 24px 0 0; font-size: 15px; color: #334155;">Tairly</p>
      </div>
    </div>
  `;
}

function formatEmailDate(date: Date): string {
  return new Date(date).toLocaleDateString('en-US', EMAIL_DATE_FORMAT);
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}
