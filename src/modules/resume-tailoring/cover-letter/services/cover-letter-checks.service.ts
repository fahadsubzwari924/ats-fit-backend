import { Injectable } from '@nestjs/common';
import { GenerationSourceService } from '../../generation-detail/services/generation-source.service';
import { GenerationChangesService } from '../../generation-detail/services/generation-changes.service';
import type { GenerationSource } from '../../generation-detail/interfaces/generation-source.interface';
import type { ResolvedGeneration } from '../../generation-detail/interfaces/resolved-generation.interface';
import type { JobAnalysisResult } from '../../interfaces/job-analysis.interface';
import type { TailoredContent } from '../../interfaces/resume-extracted-keywords.interface';
import type { CoverLetterContent } from '../../interfaces/cover-letter.interface';
import type {
  CoverLetterChecks,
  LetterCheckEvidence,
} from '../interfaces/cover-letter-checks.interface';
import { buildLetterChecks } from '../utils/letter-checks.builder';
import { experienceYears } from '../utils/experience-years.util';
import { collectResumeStrings } from '../utils/resume-text.util';
import { mustHavesInResume } from '../utils/resume-must-haves.util';

/**
 * L3 checks for a letter, against its generation: the tailored resume as
 * the user kept it (their J6 decisions applied) and the original resume
 * text, the years worked from role dates, and the J5 keyword coverage
 * (must-haves that resume has). No AI call.
 */
@Injectable()
export class CoverLetterChecksService {
  constructor(
    private readonly sources: GenerationSourceService,
    private readonly changes: GenerationChangesService,
  ) {}

  async check(
    generationId: string,
    userId: string,
    letter: CoverLetterContent,
  ): Promise<CoverLetterChecks> {
    const source = await this.sources.loadOwned(generationId, userId);
    return buildLetterChecks(letter, this.evidenceOf(source, new Date()));
  }

  /**
   * The resume the user kept (their J6 decisions applied), to write a letter
   * from; null when the decisions leave the AI's tailoring as it is.
   */
  async usersResumeContent(
    generationId: string,
    userId: string,
  ): Promise<TailoredContent | null> {
    const source = await this.sources.loadOwned(generationId, userId);
    if (!source.generation.tailored_content) return null;
    const { effective } = this.changes.resolve(source);
    return effective.isChangedByYou ? effective.content : null;
  }

  evidenceOf(source: GenerationSource, now: Date): LetterCheckEvidence {
    const { generation } = source;
    const resolved = generation.tailored_content
      ? this.changes.resolve(source)
      : null;
    const tailored = resolved?.effective.content ?? null;
    const roles =
      tailored?.experience ??
      source.original?.experience ??
      (generation.candidate_content as TailoredContent | null)?.experience ??
      [];
    return {
      resumeText: [
        ...collectResumeStrings(tailored),
        generation.original_content ?? '',
      ].join('\n'),
      experienceYears: experienceYears(roles, now),
      resumeMustHaves: this.resumeMustHaves(source, resolved),
    };
  }

  /** Must-haves the kept resume has (J5 coverage and the fit). */
  private resumeMustHaves(
    source: GenerationSource,
    resolved: ResolvedGeneration | null,
  ): string[] {
    const { generation } = source;
    const jobAnalysis = generation.job_analysis as JobAnalysisResult | null;
    const keywordAnalysis = resolved?.effective.isChangedByYou
      ? this.changes.keywordAnalysisFor(source, resolved.effective.content)
      : (resolved?.changeSet ?? this.changes.build(source)).keywordAnalysis;
    return mustHavesInResume(
      keywordAnalysis,
      jobAnalysis?.technical?.mandatorySkills ?? [],
      generation.preGenerationRelevance?.mandatoryTechs ?? [],
    );
  }
}
