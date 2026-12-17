import { Injectable } from '@nestjs/common';
import { toWholeMatchScore } from '../../../../shared/utils/whole-match-score.util';
import { withFitBand } from '../../../job-relevance/utils/fit-band.util';
import { JobRelevanceVerdict } from '../../../job-relevance/enums/job-relevance-verdict.enum';
import type { JobRelevanceResult } from '../../../job-relevance/interfaces/job-relevance.interface';
import type { WholeMatchScore } from '../../../../shared/interfaces/whole-match-score.interface';
import type { ResumeGeneration } from '../../../../database/entities/resume-generations.entity';
import {
  GenerationDetailMissing,
  GenerationOriginalSource,
} from '../enums/generation-original-source.enum';
import type { GenerationDetail } from '../interfaces/generation-detail.interface';
import type { GenerationSource } from '../interfaces/generation-source.interface';
import type { GenerationChangeSet } from '../interfaces/generation-change-set.interface';
import type { TailoredContent } from '../../interfaces/resume-extracted-keywords.interface';
import type { KeywordCoverageAnalysis } from '../../interfaces/enhanced-resume-diff.interface';
import { toGenerationResumePaper } from '../mappers/generation-resume-paper.mapper';
import { toGenerationKeywordCoverage } from '../mappers/generation-keyword-coverage.mapper';
import {
  summarizeDecisions,
  withDecisionStatuses,
} from '../builders/change-decision-status.builder';
import { GenerationSourceService } from './generation-source.service';
import { GenerationChangesService } from './generation-changes.service';

/**
 * GET /resume-tailoring/generations/:id (J5): the tailored resume with one
 * list of changes. With the user's decisions (J6) the paper, match score,
 * keyword coverage and page count are those of the resume they download.
 * Read-only, owner only, no AI call, no storage URLs.
 */
@Injectable()
export class GenerationDetailService {
  constructor(
    private readonly sources: GenerationSourceService,
    private readonly changesService: GenerationChangesService,
  ) {}

  async getDetail(
    generationId: string,
    userId: string,
  ): Promise<GenerationDetail> {
    const source = await this.sources.loadOwned(generationId, userId);
    return this.detailOf(source);
  }

  /** The detail of a loaded generation (also the J6 PATCH response). */
  detailOf(source: GenerationSource): GenerationDetail {
    const { changeSet, effective } = this.changesService.resolve(source);
    const { generation } = source;
    const fit = this.fitOf(generation);
    const isChanged = effective.isChangedByYou;
    const keywordAnalysis = isChanged
      ? this.changesService.keywordAnalysisFor(source, effective.content)
      : changeSet.keywordAnalysis;
    const matchScore = this.matchScoreOf(
      generation,
      isChanged,
      keywordAnalysis,
    );
    const changes = withDecisionStatuses(
      changeSet.changes,
      generation.change_decisions,
    );
    return {
      id: generation.id,
      jobApplicationId: generation.job_application_id ?? null,
      templateId: generation.template_id ?? null,
      createdAt: generation.created_at,
      jobPosition: generation.job_position ?? null,
      companyName: generation.company_name ?? null,
      pageCount:
        (isChanged ? generation.effective_page_count : generation.page_count) ??
        null,
      resume: toGenerationResumePaper(
        (effective.content ?? {}) as TailoredContent,
        new Set(changes.map((change) => change.id)),
        isChanged ? effective.bulletChangeIds : undefined,
      ),
      matchScore,
      fit,
      keywordCoverage: toGenerationKeywordCoverage(keywordAnalysis, fit),
      changes,
      counts: changeSet.counts,
      decisions: summarizeDecisions(
        changes,
        generation.decisions_version ?? 0,
        isChanged,
      ),
      unchangedBullets: changeSet.unchangedBullets,
      originalSource: source.originalSource,
      missing: this.missingParts(source, changeSet, fit, matchScore !== null),
    };
  }

  /**
   * "After" is re-scored on the user's version when they changed lines: the
   * coverage's `coverageOptimized` is the tailoring's deterministic
   * KeywordMatchScoringService score whenever a job analysis is saved.
   */
  private matchScoreOf(
    generation: ResumeGeneration,
    isChangedByYou: boolean,
    keywordAnalysis: KeywordCoverageAnalysis | null,
  ): WholeMatchScore | null {
    const rescored =
      isChangedByYou && generation.job_analysis && keywordAnalysis
        ? keywordAnalysis.coverageOptimized
        : null;
    const after = rescored ?? generation.matchScoreAfter;
    return toWholeMatchScore(generation.matchScoreBefore, after);
  }

  /** The fit saved with the generation, banded; null when none ran. */
  private fitOf(generation: ResumeGeneration): JobRelevanceResult | null {
    const saved = generation.preGenerationRelevance;
    if (!saved || saved.verdict === JobRelevanceVerdict.UNAVAILABLE) {
      return null;
    }
    return withFitBand(saved);
  }

  private missingParts(
    source: GenerationSource,
    changeSet: GenerationChangeSet,
    fit: JobRelevanceResult | null,
    hasMatchScore: boolean,
  ): GenerationDetailMissing[] {
    const { generation, originalSource } = source;
    const checks: Array<[boolean, GenerationDetailMissing]> = [
      [changeSet.diff === null, GenerationDetailMissing.CHANGES],
      [
        originalSource !== GenerationOriginalSource.RESUME_FILE,
        GenerationDetailMissing.ANSWER_SOURCES,
      ],
      [!generation.job_analysis, GenerationDetailMissing.KEYWORD_COVERAGE],
      [!fit?.mandatoryTechs?.length, GenerationDetailMissing.LOCKED_KEYWORDS],
      [!hasMatchScore, GenerationDetailMissing.MATCH_SCORE],
      [fit === null, GenerationDetailMissing.FIT],
      [generation.page_count == null, GenerationDetailMissing.PAGE_COUNT],
    ];
    return checks.filter(([isMissing]) => isMissing).map(([, part]) => part);
  }
}
