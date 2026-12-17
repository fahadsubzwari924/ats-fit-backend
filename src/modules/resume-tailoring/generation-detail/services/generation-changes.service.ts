import { Injectable } from '@nestjs/common';
import { ChangesDiffComputationService } from '../../services/changes-diff-computation.service';
import type { EnhancedResumeDiff } from '../../interfaces/enhanced-resume-diff.interface';
import type { JobAnalysisResult } from '../../interfaces/job-analysis.interface';
import type { TailoredContent } from '../../interfaces/resume-extracted-keywords.interface';
import { buildGenerationChanges } from '../builders/generation-changes.builder';
import { countGenerationChanges } from '../builders/change-counts.builder';
import { countUnchangedBullets } from '../builders/experience-changes.builder';
import { indexAnsweredQuestions } from '../builders/answered-questions.index';
import type { GenerationSource } from '../interfaces/generation-source.interface';
import type {
  GenerationChangeSet,
  GenerationDiffWithCounts,
} from '../interfaces/generation-change-set.interface';
import type { GenerationChangeCounts } from '../interfaces/generation-change.interface';
import { GenerationSourceService } from './generation-source.service';

/**
 * Compares a generation's original with its tailored resume once and derives
 * the change list and every count from it. The detail endpoint, the diff
 * endpoint and the /generate X-* headers all use this, so their numbers
 * agree (KB 2). No AI call.
 */
@Injectable()
export class GenerationChangesService {
  constructor(
    private readonly sources: GenerationSourceService,
    private readonly diffComputation: ChangesDiffComputationService,
  ) {}

  build(source: GenerationSource): GenerationChangeSet {
    const diff = this.computeDiff(source);
    if (!diff) {
      return {
        diff: null,
        changes: [],
        counts: countGenerationChanges([]),
        unchangedBullets: 0,
        keywordAnalysis: null,
      };
    }
    const changes = buildGenerationChanges({
      diff,
      answeredQuestions: indexAnsweredQuestions(source.questions),
    });
    const counts = countGenerationChanges(changes);
    return {
      diff: {
        ...diff,
        totalChanges: counts.total,
        sectionsChanged: counts.sectionsChanged,
      },
      changes,
      counts,
      unchangedBullets: countUnchangedBullets(diff.experience),
      keywordAnalysis: diff.keywordAnalysis,
    };
  }

  /** Counts for one of the caller's generations (404 when not theirs). */
  async countsFor(
    generationId: string,
    userId: string,
  ): Promise<GenerationChangeCounts> {
    const source = await this.sources.loadOwned(generationId, userId);
    return this.build(source).counts;
  }

  /**
   * GET /resume-tailoring/diff/:id: the same comparison as the detail, with
   * its counts. Null when there is nothing to compare with.
   */
  async diffFor(
    generationId: string,
    userId: string,
  ): Promise<GenerationDiffWithCounts | null> {
    const source = await this.sources.loadOwned(generationId, userId);
    const changeSet = this.build(source);
    return changeSet.diff
      ? { ...changeSet.diff, counts: changeSet.counts }
      : null;
  }

  private computeDiff(source: GenerationSource): EnhancedResumeDiff | null {
    const { generation, original } = source;
    const tailored = generation.tailored_content as TailoredContent | null;
    if (!original || !tailored) return null;
    const jobAnalysis = generation.job_analysis as JobAnalysisResult | null;
    return this.diffComputation.computeDiff(
      original,
      tailored,
      {
        mandatorySkills: jobAnalysis?.technical?.mandatorySkills ?? [],
        primaryKeywords: jobAnalysis?.keywords?.primary ?? [],
      },
      jobAnalysis
        ? { originalText: generation.original_content, jobAnalysis }
        : undefined,
    );
  }
}
