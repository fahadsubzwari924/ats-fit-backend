/** Facts read from an uploaded resume file itself (R3, R4). */
export interface ResumeFileFacts {
  /** SHA-256 of the file bytes (hex). */
  contentHash: string;
  /** Pages of the PDF; null when the file could not be parsed. */
  pageCount: number | null;
}
