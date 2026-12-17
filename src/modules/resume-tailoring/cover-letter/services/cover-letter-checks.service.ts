import { Injectable } from '@nestjs/common';
import { GenerationSourceService } from '../../generation-detail/services/generation-source.service';
import { GenerationChangesService } from '../../generation-detail/services/generation-changes.service';
import type { GenerationSource } from '../../generation-detail/interfaces/generation-source.interface';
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
 * L3 checks for a letter, against its generation: the tailored and the
 * original resume text, the years worked from role dates, and the J5
 * keyword coverage (must-haves the tailored resume has).
 * No AI call.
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

  evidenceOf(source: GenerationSource, now: Date): LetterCheckEvidence {
    const { generation } = source;
    const tailored = generation.tailored_content as TailoredContent | null;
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
      resumeMustHaves: this.resumeMustHaves(source),
    };
  }

  /** Must-haves the tailored resume has (J5 coverage and the fit). */
  private resumeMustHaves(source: GenerationSource): string[] {
    const { generation } = source;
    const jobAnalysis = generation.job_analysis as JobAnalysisResult | null;
    return mustHavesInResume(
      this.changes.build(source).keywordAnalysis,
      jobAnalysis?.technical?.mandatorySkills ?? [],
      generation.preGenerationRelevance?.mandatoryTechs ?? [],
    );
  }
}
