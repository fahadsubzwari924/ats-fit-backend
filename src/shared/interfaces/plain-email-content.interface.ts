/** What goes into the shared plain email card (`buildPlainEmailHtml`). */
export interface PlainEmailContent {
  /** Plain text; escaped by the layout. */
  heading: string;
  /** Ready HTML for the body, already escaped where it holds user text. */
  bodyHtml: string;
  /** Plain text under the body; defaults to "Tairly". */
  signOff?: string;
}
