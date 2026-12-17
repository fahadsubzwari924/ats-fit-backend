import type { TailoredContent } from '../../resume-tailoring/interfaces/resume-extracted-keywords.interface';

/** One archived resume in the "Past resumes" tab (`GET /users/past-resumes`). */
export interface PastResume {
  /** Pass as `archivedExtractId` to `POST /users/restore-archived-resume`. */
  extractId: string;
  fileName: string;
  uploadedAt: Date;
  archivedAt: Date;
  /** Last moment a restore is allowed (archivedAt + restore window). */
  restorableUntil: Date;
  canRestore: boolean;
  /** When the daily purge removes it (archivedAt + retention). */
  deletesAt: Date;
  /** Bytes; null when unknown (no linked file and no stored size). */
  fileSize: number | null;
  /** The original file is stored: `GET /users/past-resumes/:extractId/download` works. */
  canDownload: boolean;
  /** Pages of the PDF (R4); null for files uploaded before it was stored. */
  pageCount: number | null;
  questionsAnswered: number;
  questionsTotal: number;
}

export interface PastResumeList {
  items: PastResume[];
}

export interface AnsweredProfileQuestion {
  questionText: string;
  answer: string;
}

/** The old paper for the preview (`GET /users/past-resumes/:extractId`). */
export interface PastResumeDetail {
  extractId: string;
  fileName: string;
  archivedAt: Date;
  structuredContent: TailoredContent;
  answeredQuestions: AnsweredProfileQuestion[];
}

/** Profile question counts of one extract. */
export interface ExtractQuestionCounts {
  answered: number;
  total: number;
}

/** The columns of an uploaded file the list needs. */
export interface PastResumeFile {
  id: string;
  fileName: string;
  fileSize: number;
  pageCount: number | null;
  createdAt: Date;
}

/** Raw row of the grouped question count query (Postgres counts are strings). */
export interface QuestionCountRow {
  extractId: string;
  answered: string;
  total: string;
}
