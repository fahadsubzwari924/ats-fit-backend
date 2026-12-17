import {
  buildPlainEmailHtml,
  plainEmailParagraphs,
} from '../../../shared/emails/plain-email-layout';
import { PLAIN_EMAIL_STYLES } from '../../../shared/constants/plain-email-styles.constants';
import { escapeHtml } from '../../../shared/utils/html-escape.util';
import { SubmitContactDto } from '../dto/submit-contact.dto';
import { CONTACT_EMAILS } from '../constants/contact-emails.constants';

/** The email the owner gets for every contact-form message. */
export function buildContactNotificationHtml(dto: SubmitContactDto): string {
  const email = escapeHtml(dto.email);
  const fields = [
    ['Name', escapeHtml(dto.name)],
    [
      'Email',
      `<a href="mailto:${email}" style="${PLAIN_EMAIL_STYLES.LINK}">${email}</a>`,
    ],
    ['Subject', escapeHtml(dto.subject)],
    [
      'Message',
      `<span style="white-space: pre-wrap;">${escapeHtml(dto.message)}</span>`,
    ],
  ];
  const rows = fields
    .map(
      ([label, valueHtml]) => `
          <tr>
            <td style="${PLAIN_EMAIL_STYLES.FIELD_LABEL}">${label}</td>
            <td style="${PLAIN_EMAIL_STYLES.FIELD_VALUE}">${valueHtml}</td>
          </tr>`,
    )
    .join('');

  return buildPlainEmailHtml({
    heading: CONTACT_EMAILS.NOTIFICATION_HEADING,
    bodyHtml: `
        <table style="width: 100%; border-collapse: collapse;">${rows}
        </table>
        <p style="${PLAIN_EMAIL_STYLES.NOTE}">Reply to this email to answer ${escapeHtml(dto.name)}.</p>`,
  });
}

/** The confirmation the visitor gets after sending the contact form. */
export function buildContactConfirmationHtml(dto: SubmitContactDto): string {
  const bodyHtml = [
    plainEmailParagraphs([
      `Hi ${escapeHtml(dto.name)},`,
      'Thanks for writing. I have your message and will reply <strong>within 2 business days</strong>.',
    ]),
    `<div style="${PLAIN_EMAIL_STYLES.QUOTE_BOX}">
          <p style="${PLAIN_EMAIL_STYLES.QUOTE_LABEL}">Your message</p>
          <p style="${PLAIN_EMAIL_STYLES.QUOTE_TEXT}">${escapeHtml(dto.message)}</p>
        </div>`,
    plainEmailParagraphs([
      `In the meantime, the <a href="${CONTACT_EMAILS.QUESTIONS_URL}" style="${PLAIN_EMAIL_STYLES.LINK}">common questions</a> may already have your answer.`,
    ]),
  ].join('\n        ');

  return buildPlainEmailHtml({
    heading: CONTACT_EMAILS.CONFIRMATION_HEADING,
    bodyHtml,
    signOff: CONTACT_EMAILS.CONFIRMATION_SIGN_OFF,
  });
}
