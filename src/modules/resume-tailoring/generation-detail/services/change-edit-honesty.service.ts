import { Injectable } from '@nestjs/common';
import { ExperienceTechAllowlistService } from '../../services/experience-tech-allowlist.service';
import type { JobAnalysisResult } from '../../interfaces/job-analysis.interface';
import type { TailoredContent } from '../../interfaces/resume-extracted-keywords.interface';
import { flattenSkills } from '../../../user/mappers/resume-paper.mapper';
import { newNumbersIn } from '../builders/change-text.util';
import type { GenerationChange } from '../interfaces/generation-change.interface';
import type { GenerationSource } from '../interfaces/generation-source.interface';

/**
 * "Edited by you" (J6): an edit that adds a number, or a tool the resume
 * or the job names, that neither the original nor the tailored line has.
 * Such a line is the user's claim, outside the "Nothing invented" promise.
 */
@Injectable()
export class ChangeEditHonestyService {
  constructor(private readonly techAllowlist: ExperienceTechAllowlistService) {}

  isEditedByYou(
    change: GenerationChange,
    editedText: string,
    source: GenerationSource,
  ): boolean {
    const known = `${change.original}\n${change.tailored}`;
    if (newNumbersIn(known, editedText).length > 0) return true;
    const vocabulary = this.techAllowlist.buildTechVocabulary(
      source.generation.tailored_content as TailoredContent,
      [...this.jobTools(source), ...flattenSkills(source.original?.skills)],
    );
    return (
      this.techAllowlist.detectForbiddenTokens(
        editedText,
        known,
        new Set<string>(),
        vocabulary,
      ).length > 0
    );
  }

  private jobTools(source: GenerationSource): string[] {
    const technical = (
      source.generation.job_analysis as JobAnalysisResult | null
    )?.technical;
    if (!technical) return [];
    return [
      ...(technical.mandatorySkills ?? []),
      ...(technical.preferredSkills ?? []),
      ...(technical.programmingLanguages ?? []),
      ...(technical.frameworks ?? []),
      ...(technical.tools ?? []),
      ...(technical.databases ?? []),
      ...(technical.cloudPlatforms ?? []),
    ];
  }
}
