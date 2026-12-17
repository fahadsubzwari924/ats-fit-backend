import type {
  CoverLetterContent,
  CoverLetterMetadata,
} from '../../interfaces/cover-letter.interface';
import type { CoverLetterStatus } from '../enums/cover-letter-status.enum';
import type { CoverLetterChecks } from './cover-letter-checks.interface';

/** GET / PATCH / POST when the letter exists (L1). */
export interface CoverLetterReadyView {
  status: CoverLetterStatus.READY;
  generationId: string;
  /** The current letter: the user's edit when there is one. */
  coverLetter: CoverLetterContent;
  /** The letter as written, for "Edited by you" and Undo. */
  original: CoverLetterContent;
  isEdited: boolean;
  /** `opening`, `body.1`, `closing`, … that differ from `original`. */
  editedParagraphs: string[];
  generatedAt: Date | null;
  editedAt: Date | null;
  /** Send back on PATCH (or as If-Match); also the ETag. */
  version: number;
  /** wordCount is recounted from the current letter. */
  metadata: CoverLetterMetadata;
  checks: CoverLetterChecks;
  /** First PDF download (Q16: the letter is "ready" from then). */
  downloadedAt: Date | null;
}

/** GET / POST while the letter is being written, or after it failed (L2). */
export interface CoverLetterPendingView {
  status: CoverLetterStatus.WRITING | CoverLetterStatus.FAILED;
  generationId: string;
  startedAt: Date | null;
}

export type CoverLetterView = CoverLetterReadyView | CoverLetterPendingView;
