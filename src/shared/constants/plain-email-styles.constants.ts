/**
 * Inline styles of the plain email card that raw (non-template) emails use.
 * Same look as the Brevo templates: warm off-white page, a "Tairly" wordmark,
 * a white card, ink text and persimmon links (the app's Ink + Persimmon theme).
 */
const SANS = 'font-family: Inter, Arial, sans-serif;';
const SERIF = 'font-family: Newsreader, Georgia, serif;';

export const PLAIN_EMAIL_STYLES = {
  PAGE: `${SANS} background: #FAF8F5; padding: 32px 16px;`,
  WRAPPER: `${SANS} max-width: 560px; margin: 0 auto; color: #1C1917;`,
  WORDMARK: `${SERIF} margin: 0 4px 20px; font-size: 22px; font-weight: 500; color: #1C1917;`,
  WORDMARK_DOT:
    'display: inline-block; width: 6px; height: 6px; margin-left: 3px; border-radius: 3px; background: #B8430F;',
  CARD: 'background: #FFFFFF; border: 1px solid #E7E1DA; padding: 36px; border-radius: 12px;',
  HEADING: `${SERIF} margin: 0 0 20px; font-size: 26px; font-weight: 500; line-height: 1.25; color: #1C1917;`,
  PARAGRAPH: `${SANS} margin: 0 0 16px; font-size: 15px; line-height: 1.6; color: #57534E;`,
  SIGN_OFF: `${SANS} margin: 24px 0 0; font-size: 15px; color: #57534E;`,
  LINK: 'color: #B8430F; text-decoration: underline;',
  QUOTE_BOX:
    'background: #F3EFEA; border: 1px solid #E7E1DA; border-radius: 10px; padding: 16px 20px; margin: 24px 0;',
  QUOTE_LABEL: `${SANS} margin: 0 0 8px; font-size: 12px; font-weight: 600; color: #6B625A; text-transform: uppercase; letter-spacing: 0.06em;`,
  QUOTE_TEXT: `${SANS} margin: 0; font-size: 14px; color: #57534E; white-space: pre-wrap;`,
  FIELD_LABEL: `${SANS} padding: 8px 0; font-size: 13px; font-weight: 600; color: #6B625A; width: 90px; vertical-align: top;`,
  FIELD_VALUE: `${SANS} padding: 8px 0; font-size: 15px; color: #1C1917;`,
  NOTE: `${SANS} margin: 24px 0 0; font-size: 12px; color: #6B625A;`,
} as const;

export const PLAIN_EMAIL_DEFAULT_SIGN_OFF = 'Tairly';
