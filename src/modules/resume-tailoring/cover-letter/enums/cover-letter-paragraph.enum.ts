/**
 * Paragraph keys of a letter, as `editedParagraphs` lists them. Body
 * paragraphs are `body.1`, `body.2`, … (1-based).
 */
export enum CoverLetterParagraph {
  GREETING = 'greeting',
  OPENING = 'opening',
  BODY = 'body',
  CLOSING = 'closing',
  SIGNOFF = 'signoff',
  CANDIDATE_NAME = 'candidateName',
}
