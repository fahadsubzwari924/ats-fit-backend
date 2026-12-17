import { Injectable } from '@nestjs/common';
import { ConflictException } from '../../../../shared/exceptions/custom-http-exceptions';
import { CHANGE_DECISION_MESSAGES } from '../constants/change-decision.constants';
import type { ChangeDecisions } from '../interfaces/change-decision.interface';
import type { TailoredContent } from '../../interfaces/resume-extracted-keywords.interface';
import type { GenerationSource } from '../interfaces/generation-source.interface';
import type { GenerationChangeSet } from '../interfaces/generation-change-set.interface';
import type {
  DecisionPdf,
  StoredEffectivePdf,
} from '../interfaces/generation-render.interface';
import { GenerationChangesService } from './generation-changes.service';
import { GenerationRenderThrottleService } from './generation-render-throttle.service';
import { EffectivePdfService } from './effective-pdf.service';
import { GenerationSourceService } from './generation-source.service';

/**
 * Which PDF a set of decisions needs (J6): none when they leave the AI's
 * content as it is (the AI's PDF is downloaded), the current one when the
 * content didn't change, else a new render in the generation's template.
 * Only a new render counts toward the hourly budget.
 */
@Injectable()
export class DecisionPdfService {
  constructor(
    private readonly sources: GenerationSourceService,
    private readonly changes: GenerationChangesService,
    private readonly throttle: GenerationRenderThrottleService,
    private readonly effectivePdfs: EffectivePdfService,
  ) {}

  changeSetOf(source: GenerationSource): GenerationChangeSet {
    return this.changes.build(source);
  }

  async pdfFor(
    source: GenerationSource,
    decisions: ChangeDecisions | null,
    currentKey: string | null,
  ): Promise<DecisionPdf> {
    const { generation } = source;
    const changeSet = this.changes.build(source);
    const before = this.changes.resolve(
      source,
      generation.change_decisions,
      changeSet,
    ).effective;
    const after = this.changes.resolve(source, decisions, changeSet).effective;
    if (!after.isChangedByYou) {
      return { stored: null, isNew: false, matchScoreAfter: null };
    }
    const matchScoreAfter = this.matchScoreOf(source, after.content);
    const isSameContent =
      before.isChangedByYou &&
      JSON.stringify(before.content) === JSON.stringify(after.content);
    if (isSameContent && currentKey) {
      const pageCount = generation.effective_page_count ?? null;
      return {
        stored: { key: currentKey, pageCount },
        isNew: false,
        matchScoreAfter,
      };
    }
    if (!generation.template_id || !generation.tailored_content) {
      throw new ConflictException(CHANGE_DECISION_MESSAGES.noContent);
    }
    await this.throttle.assertCanRenderDecision(generation.user_id);
    const stored = await this.effectivePdfs.store(
      generation,
      after.content,
      generation.template_id,
    );
    return { stored, isNew: true, matchScoreAfter };
  }

  /**
   * The tailoring's deterministic "after" score (KeywordMatchScoringService,
   * via the coverage) of the user's version; null without a job analysis.
   */
  private matchScoreOf(
    source: GenerationSource,
    content: TailoredContent,
  ): number | null {
    if (!source.generation.job_analysis) return null;
    return (
      this.changes.keywordAnalysisFor(source, content)?.coverageOptimized ??
      null
    );
  }

  /**
   * J9 with decisions: the user's version in the new template, so a template
   * change keeps them. Null when the decisions leave the AI's content as it
   * is. Counted by J9's own budget, not this one.
   */
  async storeInTemplate(
    generationId: string,
    userId: string,
    templateId: string,
  ): Promise<StoredEffectivePdf | null> {
    const source = await this.sources.loadOwned(generationId, userId);
    const { effective } = this.changes.resolve(source);
    if (!effective.isChangedByYou) return null;
    return this.effectivePdfs.store(
      source.generation,
      effective.content,
      templateId,
    );
  }

  /** Removes a PDF this request stored but could not save. */
  discard(stored: StoredEffectivePdf | null): Promise<void> {
    return this.effectivePdfs.deleteBestEffort(stored?.key);
  }

  /** Removes the PDF a save replaced. */
  discardKey(key: string | null): Promise<void> {
    return this.effectivePdfs.deleteBestEffort(key);
  }
}
