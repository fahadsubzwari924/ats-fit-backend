import { Injectable } from '@nestjs/common';
import { ConflictException } from '../../../../shared/exceptions/custom-http-exceptions';
import { ERROR_CODES } from '../../../../shared/constants/error-codes';
import type { CoverLetterContent } from '../../interfaces/cover-letter.interface';
import { COVER_LETTER_MESSAGES } from '../constants/cover-letter.constants';
import type { WrittenCoverLetterState } from '../interfaces/cover-letter-state.interface';
import type { CoverLetterReadyView } from '../interfaces/cover-letter-view.interface';
import { CoverLetterStateRepository } from '../repositories/cover-letter-state.repository';
import {
  applyLetterEdit,
  editedParagraphKeys,
} from '../utils/cover-letter-paragraphs.util';
import {
  currentContent,
  writtenContent,
} from '../utils/cover-letter-view.mapper';
import { CoverLetterViewService } from './cover-letter-view.service';

/**
 * PATCH /resume-tailoring/cover-letter/:id (L1, TODO 3): saves the user's
 * edit of the letter. Optimistic concurrency: the client sends the version
 * it edited; a stale version gets 409 with the current one, so a slow save
 * can't overwrite a newer one. Sending the original text back ("Undo")
 * clears the edit. No AI call, no credit.
 */
@Injectable()
export class CoverLetterEditingService {
  constructor(
    private readonly states: CoverLetterStateRepository,
    private readonly views: CoverLetterViewService,
  ) {}

  async edit(
    generationId: string,
    userId: string,
    edit: Partial<CoverLetterContent>,
    expectedVersion: number,
  ): Promise<CoverLetterReadyView> {
    const state = await this.views.findWrittenState(generationId, userId);
    if (state.version !== expectedVersion) throw this.conflict(state);

    const content = applyLetterEdit(currentContent(state), edit);
    const isEdited =
      editedParagraphKeys(writtenContent(state.written), content).length > 0;
    const isSaved = await this.states.saveEdit(
      generationId,
      userId,
      { content, expectedVersion },
      isEdited,
    );
    const saved = await this.views.findWrittenState(generationId, userId);
    if (!isSaved) throw this.conflict(saved);
    return this.views.readyView(saved, userId);
  }

  private conflict(state: WrittenCoverLetterState): ConflictException {
    return new ConflictException(
      COVER_LETTER_MESSAGES.versionConflict,
      ERROR_CODES.COVER_LETTER_VERSION_CONFLICT,
      undefined,
      {
        currentVersion: state.version,
        coverLetter: currentContent(state),
        editedAt: state.editedAt,
      },
    );
  }
}
