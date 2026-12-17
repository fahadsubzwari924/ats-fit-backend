import type { UserContext } from '../../../auth/types/user-context.type';
import type {
  CoverLetterContent,
  CoverLetterResult,
} from '../../interfaces/cover-letter.interface';
import type { CoverLetterStatus } from '../enums/cover-letter-status.enum';

/** A generation's letter columns, read by the cover-letter services. */
export interface CoverLetterState {
  generationId: string;
  /** The letter as written (never changed by edits). */
  written: CoverLetterResult | null;
  /** The user's saved edit of it; null when unedited. */
  edited: CoverLetterContent | null;
  status: CoverLetterStatus;
  startedAt: Date | null;
  generatedAt: Date | null;
  editedAt: Date | null;
  version: number;
  downloadedAt: Date | null;
  jobPosition: string | null;
  companyName: string | null;
}

/** What writing a letter needs from the generation. */
export interface CoverLetterWritingInput {
  jobAnalysis: Record<string, unknown>;
  candidateContent: Record<string, unknown>;
  companyName: string;
  jobPosition: string;
  /**
   * True when the user accepted / reverted / edited lines into a resume of
   * their own (J6): the letter is then written from that resume.
   */
  hasUsersResume?: boolean;
}

/** A saved edit: the new content and the version the client edited. */
export interface CoverLetterEdit {
  content: CoverLetterContent;
  expectedVersion: number;
}

/** The state of a letter that has been written. */
export type WrittenCoverLetterState = CoverLetterState & {
  written: CoverLetterResult;
};

/** A rendered letter PDF. */
export interface CoverLetterPdf {
  buffer: Buffer;
  filename: string;
}

/** The signed-in user's context, with the id known to be there. */
export interface SignedInUserContext extends UserContext {
  userId: string;
}
