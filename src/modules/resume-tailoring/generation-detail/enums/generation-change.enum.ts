/** What a change touches on the resume (J5). */
export enum GenerationChangeKind {
  SUMMARY = 'summary',
  BULLET = 'bullet',
  SKILLS = 'skills',
  /** The headline under the name, or a role's job title. */
  TITLE = 'title',
  /** A line the new resume no longer has (TODO 17). */
  REMOVED = 'removed',
}

/** Where the new wording came from. */
export enum GenerationChangeSource {
  /** Adds a number from the user's answer to the question on that line. */
  ANSWER = 'answer',
  REWORDED = 'reworded',
}

/** Accept / revert per change is J6 (later, Q9): always `pending` for now. */
export enum GenerationChangeStatus {
  PENDING = 'pending',
  ACCEPTED = 'accepted',
  REVERTED = 'reverted',
}
