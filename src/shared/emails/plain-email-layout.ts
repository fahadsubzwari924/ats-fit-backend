import {
  PLAIN_EMAIL_DEFAULT_SIGN_OFF,
  PLAIN_EMAIL_STYLES,
} from '../constants/plain-email-styles.constants';
import { PlainEmailContent } from '../interfaces/plain-email-content.interface';
import { escapeHtml } from '../utils/html-escape.util';

/** The plain card every raw email uses (account deleted, contact, Google sign-in). */
export function buildPlainEmailHtml(content: PlainEmailContent): string {
  const signOff = content.signOff ?? PLAIN_EMAIL_DEFAULT_SIGN_OFF;
  return `
    <div style="${PLAIN_EMAIL_STYLES.PAGE}">
    <div style="${PLAIN_EMAIL_STYLES.WRAPPER}">
      <p style="${PLAIN_EMAIL_STYLES.WORDMARK}">Tairly<span style="${PLAIN_EMAIL_STYLES.WORDMARK_DOT}"></span></p>
      <div style="${PLAIN_EMAIL_STYLES.CARD}">
        <h1 style="${PLAIN_EMAIL_STYLES.HEADING}">${escapeHtml(content.heading)}</h1>
        ${content.bodyHtml}
        <p style="${PLAIN_EMAIL_STYLES.SIGN_OFF}">${escapeHtml(signOff)}</p>
      </div>
    </div>
    </div>
  `;
}

/** Paragraphs of ready HTML in the card's paragraph style. */
export function plainEmailParagraphs(paragraphsHtml: string[]): string {
  return paragraphsHtml
    .map((html) => `<p style="${PLAIN_EMAIL_STYLES.PARAGRAPH}">${html}</p>`)
    .join('\n        ');
}
