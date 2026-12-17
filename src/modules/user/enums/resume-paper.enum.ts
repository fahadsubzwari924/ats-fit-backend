/** Enrichment of the active resume, for the Ready screen to poll (O5). */
export enum ResumeEnrichmentStatus {
  NONE = 'none',
  QUEUED = 'queued',
  PROCESSING = 'processing',
  DONE = 'done',
  FAILED = 'failed',
}

/** Reading state of the active resume besides the named stages. */
export enum ResumePaperReadingState {
  QUEUED = 'queued',
  FAILED = 'failed',
}
