import { Injectable } from '@nestjs/common';
import { toWholeMatchScore } from '../../../../shared/utils/whole-match-score.util';
import { withFitBand } from '../../../job-relevance/utils/fit-band.util';
import { JobRelevanceVerdict } from '../../../job-relevance/enums/job-relevance-verdict.enum';
import type { JobRelevanceResult } from '../../../job-relevance/interfaces/job-relevance.interface';
import type { TailoredContent } from '../../interfaces/resume-extracted-keywords.interface';
import type { ResumeGeneration } from '../../../../database/entities/resume-generations.entity';
import {
  GenerationDetailMissing,
  GenerationOriginalSource,
} from '../enums/generation-original-source.enum';
import type { GenerationDetail } from '../interfaces/generation-detail.interface';
import type { GenerationSource } from '../interfaces/generation-source.interface';
import type { GenerationChangeSet } from '../interfaces/generation-change-set.interface';
import { toGenerationResumePaper } from '../mappers/generation-resume-paper.mapper';
import { toGenerationKeywordCoverage } from '../mappers/generation-keyword-coverage.mapper';
import { GenerationSourceService } from './generation-source.service';
import { GenerationChangesService } from './generation-changes.service';

/**
 * GET /resume-tailoring/generations/:id (J5): the tailored resume with one
 * list of changes. Read-only, owner only, no AI call, no storage URLs.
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
    const changeSet = this.changesService.build(source);
    const { generation } = source;
    const fit = this.fitOf(generation);
    const matchScore = toWholeMatchScore(
      generation.matchScoreBefore,
      generation.matchScoreAfter,
    );
    const tailored = (generation.tailored_content ?? {}) as TailoredContent;
    return {
      id: generation.id,
      jobApplicationId: generation.job_application_id ?? null,
      templateId: generation.template_id ?? null,
      createdAt: generation.created_at,
      jobPosition: generation.job_position ?? null,
      companyName: generation.company_name ?? null,
      pageCount: generation.page_count ?? null,
      resume: toGenerationResumePaper(
        tailored,
        new Set(changeSet.changes.map((change) => change.id)),
      ),
      matchScore,
      fit,
      keywordCoverage: toGenerationKeywordCoverage(
        changeSet.keywordAnalysis,
        fit,
      ),
      changes: changeSet.changes,
      counts: changeSet.counts,
      unchangedBullets: changeSet.unchangedBullets,
      originalSource: source.originalSource,
      missing: this.missingParts(source, changeSet, fit, matchScore !== null),
    };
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
