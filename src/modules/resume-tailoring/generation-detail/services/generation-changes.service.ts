import { Injectable } from '@nestjs/common';
import { ChangesDiffComputationService } from '../../services/changes-diff-computation.service';
import type {
  EnhancedResumeDiff,
  KeywordCoverageAnalysis,
} from '../../interfaces/enhanced-resume-diff.interface';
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
import { buildDecidedTexts } from '../builders/decided-texts.builder';
import { buildEffectiveResume } from '../builders/effective-content.builder';
import type { ChangeDecisions } from '../interfaces/change-decision.interface';
import type { ResolvedGeneration } from '../interfaces/resolved-generation.interface';

/**
 * Compares a generation's original with its tailored resume once and derives
 * the change list and every count from it. The detail endpoint, the diff
 * endpoint and the /generate X-* headers all use this, so their numbers
 * agree (KB 2). Also applies the user's decisions on that list (J6): the
 * resume they download. No AI call.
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

  /**
   * The AI's change list and the resume with the user's decisions applied:
   * the saved ones, or `decisions` when given (a decision being saved).
   */
  resolve(
    source: GenerationSource,
    decisions: ChangeDecisions | null = source.generation.change_decisions,
    changeSet: GenerationChangeSet = this.build(source),
  ): ResolvedGeneration {
    const effective = buildEffectiveResume(
      source.generation.tailored_content as TailoredContent,
      source.original,
      changeSet.diff,
      buildDecidedTexts(changeSet.changes, decisions),
    );
    return { changeSet, effective };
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

  /**
   * Keyword coverage of other content (the user's effective version, J6)
   * against the same original and job. Null without an original.
   */
  keywordAnalysisFor(
    source: GenerationSource,
    content: TailoredContent,
  ): KeywordCoverageAnalysis | null {
    return this.computeDiff(source, content)?.keywordAnalysis ?? null;
  }

  private computeDiff(
    source: GenerationSource,
    tailored = source.generation.tailored_content as TailoredContent | null,
  ): EnhancedResumeDiff | null {
    const { generation, original } = source;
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
