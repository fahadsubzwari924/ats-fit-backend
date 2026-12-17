/** What the user can decide on one change (J6). */
export enum ChangeDecisionStatus {
  /** Keep the tailored text. */
  ACCEPTED = 'accepted',
  /** Back to the original text; a removed line comes back. */
  REVERTED = 'reverted',
  /** The user's own text (`editedText`). */
  EDITED = 'edited',
}
