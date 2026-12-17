import { Injectable } from '@nestjs/common';
import { NotFoundException } from '../../../../shared/exceptions/custom-http-exceptions';
import { ERROR_CODES } from '../../../../shared/constants/error-codes';
import { COVER_LETTER_MESSAGES } from '../constants/cover-letter.constants';
import { CoverLetterStatus } from '../enums/cover-letter-status.enum';
import type {
  CoverLetterState,
  CoverLetterWritingInput,
  WrittenCoverLetterState,
} from '../interfaces/cover-letter-state.interface';
import type {
  CoverLetterReadyView,
  CoverLetterView,
} from '../interfaces/cover-letter-view.interface';
import { CoverLetterStateRepository } from '../repositories/cover-letter-state.repository';
import {
  currentContent,
  effectiveStatus,
  toPendingView,
  toReadyView,
} from '../utils/cover-letter-view.mapper';
import { CoverLetterChecksService } from './cover-letter-checks.service';

/**
 * GET /resume-tailoring/cover-letter/:id (L1, L2): the letter with its
 * edits and checks, or `{status, startedAt}` while it is written or after
 * a failed write. 404 when the generation isn't the caller's or has no
 * letter and none was started. Never uses a credit.
 */
@Injectable()
export class CoverLetterViewService {
  constructor(
    private readonly states: CoverLetterStateRepository,
    private readonly checks: CoverLetterChecksService,
  ) {}

  async getView(
    generationId: string,
    userId: string,
  ): Promise<CoverLetterView> {
    return this.viewOf(await this.findOwnedState(generationId, userId), userId);
  }

  async viewOf(
    state: CoverLetterState,
    userId: string,
  ): Promise<CoverLetterView> {
    const status = effectiveStatus(state, new Date());
    if (status === CoverLetterStatus.READY) {
      return this.readyView(state as WrittenCoverLetterState, userId);
    }
    if (
      status === CoverLetterStatus.WRITING ||
      status === CoverLetterStatus.FAILED
    ) {
      return toPendingView(state, status);
    }
    throw this.letterNotFound();
  }

  async readyView(
    state: WrittenCoverLetterState,
    userId: string,
  ): Promise<CoverLetterReadyView> {
    const checks = await this.checks.check(
      state.generationId,
      userId,
      currentContent(state),
    );
    return toReadyView(state, checks);
  }

  /**
   * The input a letter is written from: the tailored resume with the user's
   * J6 decisions applied; the pre-tailoring content only when there is none.
   */
  async withUsersResume(
    input: CoverLetterWritingInput,
    generationId: string,
    userId: string,
  ): Promise<CoverLetterWritingInput> {
    const usersResume = await this.checks.usersResumeContent(
      generationId,
      userId,
    );
    return usersResume
      ? { ...input, candidateContent: { ...usersResume } }
      : input;
  }

  /** The letter's state; 404 when the generation isn't the caller's. */
  async findOwnedState(
    generationId: string,
    userId: string,
  ): Promise<CoverLetterState> {
    const state = await this.states.findOwned(generationId, userId);
    if (!state) {
      throw new NotFoundException(
        COVER_LETTER_MESSAGES.generationNotFound,
        ERROR_CODES.RESUME_NOT_FOUND,
      );
    }
    return state;
  }

  /** The state of a letter that exists; 404 otherwise. */
  async findWrittenState(
    generationId: string,
    userId: string,
  ): Promise<WrittenCoverLetterState> {
    const state = await this.findOwnedState(generationId, userId);
    if (!state.written) throw this.letterNotFound();
    return state as WrittenCoverLetterState;
  }

  private letterNotFound(): NotFoundException {
    return new NotFoundException(
      COVER_LETTER_MESSAGES.letterNotFound,
      ERROR_CODES.RESUME_NOT_FOUND,
    );
  }
}
