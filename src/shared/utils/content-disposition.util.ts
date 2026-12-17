const FALLBACK_FILE_NAME = 'resume';

const PATH_SEPARATORS = new Set(['/', '\\']);

/** Control characters (incl. CR/LF) and path separators never belong in a header file name. */
function isUnsafeCharacter(char: string): boolean {
  const code = char.charCodeAt(0);
  return code < 0x20 || code === 0x7f || PATH_SEPARATORS.has(char);
}

/** Anything a quoted ASCII `filename="..."` cannot carry safely. */
const NON_QUOTABLE_ASCII = /[^ -~]|["%]/g;
/** Characters `encodeURIComponent` leaves alone but RFC 5987 `attr-char` does not allow. */
const RFC5987_RESERVED = /['()*]/g;

function encodeRfc5987(value: string): string {
  return encodeURIComponent(value).replace(
    RFC5987_RESERVED,
    (char) => `%${char.charCodeAt(0).toString(16).toUpperCase()}`,
  );
}

/**
 * `Content-Disposition` that makes the browser download a file under its
 * original name: a quoted ASCII `filename` for old clients plus an RFC 5987
 * `filename*` (UTF-8) that keeps non-ASCII names such as "Résumé.pdf".
 */
export function buildAttachmentDisposition(fileName: string): string {
  const safeName =
    Array.from(fileName ?? '')
      .map((char) => (isUnsafeCharacter(char) ? '_' : char))
      .join('')
      .trim() || FALLBACK_FILE_NAME;
  const asciiName = safeName.replace(NON_QUOTABLE_ASCII, '_');
  return `attachment; filename="${asciiName}"; filename*=UTF-8''${encodeRfc5987(safeName)}`;
}
