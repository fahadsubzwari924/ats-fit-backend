import type {
  CoverLetterContent,
  CoverLetterResult,
} from '../../interfaces/cover-letter.interface';
import { COVER_LETTER_WRITING_STALE_MS } from '../constants/cover-letter.constants';
import { CoverLetterStatus } from '../enums/cover-letter-status.enum';
import type { CoverLetterChecks } from '../interfaces/cover-letter-checks.interface';
import type {
  CoverLetterState,
  WrittenCoverLetterState,
} from '../interfaces/cover-letter-state.interface';
import type {
  CoverLetterPendingView,
  CoverLetterReadyView,
} from '../interfaces/cover-letter-view.interface';
import {
  countLetterWords,
  editedParagraphKeys,
} from './cover-letter-paragraphs.util';

/** A write that started before this moment is dead (L2). */
export function writingStaleBefore(now: Date): Date {
  return new Date(now.getTime() - COVER_LETTER_WRITING_STALE_MS);
}

/**
 * The status the client sees: a letter that exists is ready, and a write
 * older than the stale limit is failed (it can be retried).
 */
export function effectiveStatus(
  state: CoverLetterState,
  now: Date,
): CoverLetterStatus {
  if (state.written) return CoverLetterStatus.READY;
  if (state.status !== CoverLetterStatus.WRITING) {
    return state.status === CoverLetterStatus.READY
      ? CoverLetterStatus.NONE
      : state.status;
  }
  const isStale = !state.startedAt || state.startedAt < writingStaleBefore(now);
  return isStale ? CoverLetterStatus.FAILED : CoverLetterStatus.WRITING;
}

/** The letter as written, with `body` always a list. */
export function writtenContent(letter: CoverLetterResult): CoverLetterContent {
  const content = letter.coverLetter;
  return {
    ...content,
    body: Array.isArray(content.body) ? content.body : [String(content.body)],
  };
}

/** The letter the user sees and downloads: their edit, else as written. */
export function currentContent(
  state: WrittenCoverLetterState,
): CoverLetterContent {
  return state.edited ?? writtenContent(state.written);
}

export function toReadyView(
  state: WrittenCoverLetterState,
  checks: CoverLetterChecks,
): CoverLetterReadyView {
  const original = writtenContent(state.written);
  const current = currentContent(state);
  const editedParagraphs = state.edited
    ? editedParagraphKeys(original, current)
    : [];
  const isEdited = editedParagraphs.length > 0;
  return {
    status: CoverLetterStatus.READY,
    generationId: state.generationId,
    coverLetter: current,
    original,
    isEdited,
    editedParagraphs,
    generatedAt: state.generatedAt,
    editedAt: isEdited ? state.editedAt : null,
    version: state.version,
    metadata: {
      ...state.written.metadata,
      wordCount: countLetterWords(current),
    },
    checks,
    downloadedAt: state.downloadedAt,
  };
}

export function toPendingView(
  state: CoverLetterState,
  status: CoverLetterStatus.WRITING | CoverLetterStatus.FAILED,
): CoverLetterPendingView {
  return {
    status,
    generationId: state.generationId,
    startedAt: state.startedAt,
  };
}
