/**
 * A short-lived link to download one of the user's resume files
 * (`GET /users/resumes/active/download`, `GET /users/past-resumes/:extractId/download`).
 */
export interface ResumeDownloadLink {
  /** Presigned GET URL; the browser saves the file under `fileName`. */
  url: string;
  /** When `url` stops working (a few minutes after it is issued). */
  expiresAt: Date;
  /** Original name of the uploaded file. */
  fileName: string;
}

/** The columns of a stored resume file needed to sign a download. */
export interface StoredResumeFileRef {
  id: string;
  fileName: string;
  s3Url: string;
}
