/** What a timeline event is about (`GET /job-applications/:id/timeline`). */
export enum JobTimelineEventKind {
  /** Job saved (created as wishlist / interested). */
  SAVED = 'saved',
  /** Job added straight into a later status (e.g. tracked as Applied). */
  CREATED = 'created',
  STATUS_CHANGED = 'status_changed',
  TAILORED = 'tailored',
  /** First download of a tailored PDF: the resume is ready (Q16). */
  RESUME_DOWNLOADED = 'resume_downloaded',
  /** The generation's cover letter was written (L1 `generatedAt`). */
  COVER_LETTER_WRITTEN = 'cover_letter_written',
  /** First download of the letter PDF: the letter is ready (Q16). */
  COVER_LETTER_DOWNLOADED = 'cover_letter_downloaded',
  INTERVIEW_REMINDER = 'interview_reminder',
  INTERVIEW = 'interview',
  NOTE_ADDED = 'note_added',
  /** "Add an update": the user's own dated event (Q14). */
  UPDATE = 'update',
}
