import { Injectable } from '@nestjs/common';
import { GenerationSourceService } from '../../generation-detail/services/generation-source.service';
import { GenerationChangesService } from '../../generation-detail/services/generation-changes.service';
import { sameTech } from '../../generation-detail/mappers/generation-keyword-coverage.mapper';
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

/**
 * L3 checks for a letter, against its generation: the tailored and the
 * original resume text, the years worked from role dates, and the J5
 * keyword coverage (still-missing keywords that are must-haves).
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
      missingMustHaves: this.missingMustHaves(source),
    };
  }

  /** J5's still-missing keywords that the job lists as must-haves. */
  private missingMustHaves(source: GenerationSource): string[] {
    const stillMissing =
      this.changes.build(source).keywordAnalysis?.stillMissing ?? [];
    const { generation } = source;
    const jobAnalysis = generation.job_analysis as JobAnalysisResult | null;
    const mustHaves = [
      ...(jobAnalysis?.technical?.mandatorySkills ?? []),
      ...(generation.preGenerationRelevance?.mandatoryTechs ?? []).map(
        (tech) => tech.name,
      ),
    ];
    return stillMissing.filter((keyword) =>
      mustHaves.some((mustHave) => sameTech(keyword, mustHave)),
    );
  }
}
