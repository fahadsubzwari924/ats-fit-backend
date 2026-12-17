/**
 * Inline styles of the plain email card that raw (non-template) emails use:
 * a white card, dark heading, slate text, no coloured header.
 */
export const PLAIN_EMAIL_STYLES = {
  WRAPPER:
    'font-family: Inter, sans-serif; max-width: 600px; margin: 0 auto; color: #0f172a;',
  CARD: 'background: #ffffff; border: 1px solid #e2e8f0; padding: 32px; border-radius: 12px;',
  HEADING: 'margin: 0 0 24px; font-size: 20px; font-weight: 700;',
  PARAGRAPH:
    'margin: 0 0 16px; font-size: 15px; line-height: 1.6; color: #334155;',
  SIGN_OFF: 'margin: 24px 0 0; font-size: 15px; color: #334155;',
  LINK: 'color: #2563eb;',
  QUOTE_BOX:
    'background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 8px; padding: 16px 20px; margin: 24px 0;',
  QUOTE_LABEL:
    'margin: 0 0 8px; font-size: 12px; font-weight: 600; color: #64748b; text-transform: uppercase; letter-spacing: 0.06em;',
  QUOTE_TEXT:
    'margin: 0; font-size: 14px; color: #475569; white-space: pre-wrap;',
  FIELD_LABEL:
    'padding: 8px 0; font-size: 13px; font-weight: 600; color: #64748b; width: 90px; vertical-align: top;',
  FIELD_VALUE: 'padding: 8px 0; font-size: 15px; color: #0f172a;',
  NOTE: 'margin: 24px 0 0; font-size: 12px; color: #94a3b8;',
} as const;

export const PLAIN_EMAIL_DEFAULT_SIGN_OFF = 'Tairly';
