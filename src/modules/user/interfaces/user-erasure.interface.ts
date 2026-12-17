/** Files in S3 that belong to an erased account, read before its rows go. */
export interface ErasedAccountFiles {
  /** `user_resumes."s3Url"`, active and archived (candidates bucket). */
  uploadedResumeUrls: string[];
  /** `resume_generations.pdf_s3_key` and `effective_pdf_s3_key` (tailored PDFs bucket). */
  tailoredPdfKeys: string[];
}

/** What is left in memory after the account's rows are gone. */
export interface ErasedAccount {
  userId: string;
  email: string;
  fullName: string | null;
  /** End of a cancelled Pro that still had paid days; they end now. */
  forfeitedProEndsOn: Date | null;
  files: ErasedAccountFiles;
  /** Rows deleted or anonymised per table (no personal data). */
  rowCounts: Record<string, number>;
}

/** One statement of the erasure, in the order it runs. */
export interface ErasureStep {
  table: string;
  sql: string;
}

/** The user row as the erasure transaction locks it. */
export interface LockedAccountRow {
  id: string;
  email: string;
  full_name: string | null;
}

/** What the "account deleted" email says. */
export interface AccountDeletedEmailContent {
  fullName: string | null;
  deletedOn: Date;
  forfeitedProEndsOn: Date | null;
}
