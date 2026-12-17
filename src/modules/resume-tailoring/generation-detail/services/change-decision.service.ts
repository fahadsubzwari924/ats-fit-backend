import { Injectable } from '@nestjs/common';
import {
  BadRequestException,
  ConflictException,
  NotFoundException,
} from '../../../../shared/exceptions/custom-http-exceptions';
import { ERROR_CODES } from '../../../../shared/constants/error-codes';
import { CHANGE_DECISION_MESSAGES } from '../constants/change-decision.constants';
import { ChangeDecisionStatus } from '../enums/change-decision-status.enum';
import {
  canEditChange,
  createChangeDecision,
} from '../builders/change-decision.factory';
import type {
  ChangeDecisionRequest,
  ChangeDecisions,
} from '../interfaces/change-decision.interface';
import type { GenerationChange } from '../interfaces/generation-change.interface';
import type { GenerationDetail } from '../interfaces/generation-detail.interface';
import type { GenerationSource } from '../interfaces/generation-source.interface';
import { GenerationDecisionsRepository } from '../repositories/generation-decisions.repository';
import { GenerationSourceService } from './generation-source.service';
import { GenerationDetailService } from './generation-detail.service';
import { ChangeEditHonestyService } from './change-edit-honesty.service';
import { DecisionPdfService } from './decision-pdf.service';

/**
 * PATCH …/generations/:id/changes/:changeId and POST …/changes/reset (J6).
 * A decision is saved only with the PDF built from it: the content is
 * rebuilt from the AI's version and every decision, re-scored without AI,
 * re-rendered (no credit) when it changed, then saved on the version the
 * client saw. Returns the J5 detail.
 */
@Injectable()
export class ChangeDecisionService {
  constructor(
    private readonly sources: GenerationSourceService,
    private readonly details: GenerationDetailService,
    private readonly decisionsStore: GenerationDecisionsRepository,
    private readonly honesty: ChangeEditHonestyService,
    private readonly decisionPdfs: DecisionPdfService,
  ) {}

  async decide(
    generationId: string,
    userId: string,
    changeId: string,
    request: ChangeDecisionRequest,
  ): Promise<GenerationDetail> {
    const source = await this.sources.loadOwned(generationId, userId);
    this.assertVersion(source, request.expectedVersion);
    const changeSet = this.decisionPdfs.changeSetOf(source);
    const change = changeSet.changes.find((item) => item.id === changeId);
    if (!change) {
      throw new NotFoundException(
        CHANGE_DECISION_MESSAGES.changeNotFound,
        ERROR_CODES.CHANGE_NOT_FOUND,
      );
    }
    this.assertDecidable(change, request);
    const decision = createChangeDecision(
      change,
      request,
      (editedText) => this.honesty.isEditedByYou(change, editedText, source),
      new Date(),
    );
    const decisions: ChangeDecisions = {
      ...(source.generation.change_decisions ?? {}),
      [changeId]: decision,
    };
    return this.save(source, decisions, request.expectedVersion);
  }

  /** Back to the AI's version: no decisions, no PDF of the user's. */
  async reset(
    generationId: string,
    userId: string,
    expectedVersion?: number,
  ): Promise<GenerationDetail> {
    const source = await this.sources.loadOwned(generationId, userId);
    const currentVersion = source.generation.decisions_version ?? 0;
    if (expectedVersion !== undefined) {
      this.assertVersion(source, expectedVersion);
    }
    return this.save(source, null, currentVersion);
  }

  private async save(
    source: GenerationSource,
    decisions: ChangeDecisions | null,
    expectedVersion: number,
  ): Promise<GenerationDetail> {
    const { generation } = source;
    const snapshot = await this.decisionsStore.findSnapshot(
      generation.id,
      generation.user_id,
    );
    const pdf = await this.decisionPdfs.pdfFor(
      source,
      decisions,
      snapshot?.effectivePdfKey ?? null,
    );
    const isSaved = await this.decisionsStore.save(
      generation.id,
      generation.user_id,
      {
        decisions:
          decisions && Object.keys(decisions).length ? decisions : null,
        effectivePdf: pdf.stored,
        matchScoreAfter: pdf.matchScoreAfter,
        expectedVersion,
        templateId: generation.template_id ?? null,
      },
    );
    if (!isSaved) {
      if (pdf.isNew) await this.decisionPdfs.discard(pdf.stored);
      throw await this.conflict(source);
    }
    if (snapshot?.effectivePdfKey !== (pdf.stored?.key ?? null)) {
      await this.decisionPdfs.discardKey(snapshot?.effectivePdfKey ?? null);
    }
    return this.details.getDetail(generation.id, generation.user_id);
  }

  private assertDecidable(
    change: GenerationChange,
    request: ChangeDecisionRequest,
  ): void {
    if (request.status !== ChangeDecisionStatus.EDITED) return;
    if (!canEditChange(change)) {
      throw new BadRequestException(
        CHANGE_DECISION_MESSAGES.editNotAllowed,
        ERROR_CODES.CHANGE_EDIT_NOT_ALLOWED,
      );
    }
    if (!request.editedText?.trim()) {
      throw new BadRequestException(
        CHANGE_DECISION_MESSAGES.editTextRequired,
        ERROR_CODES.CHANGE_EDIT_TEXT_REQUIRED,
      );
    }
  }

  private assertVersion(
    source: GenerationSource,
    expectedVersion: number,
  ): void {
    const currentVersion = source.generation.decisions_version ?? 0;
    if (currentVersion !== expectedVersion) {
      throw this.conflictAt(currentVersion);
    }
  }

  private async conflict(source: GenerationSource): Promise<ConflictException> {
    const { generation } = source;
    const snapshot = await this.decisionsStore.findSnapshot(
      generation.id,
      generation.user_id,
    );
    return this.conflictAt(snapshot?.version ?? generation.decisions_version);
  }

  private conflictAt(currentVersion: number): ConflictException {
    return new ConflictException(
      CHANGE_DECISION_MESSAGES.versionConflict,
      ERROR_CODES.DECISIONS_VERSION_CONFLICT,
      undefined,
      { currentVersion },
    );
  }
}
