import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { ResumeGeneration } from '../../../../database/entities/resume-generations.entity';
import { ExtractedResumeContent } from '../../../../database/entities/extracted-resume-content.entity';
import { NotFoundException } from '../../../../shared/exceptions/custom-http-exceptions';
import { ERROR_CODES } from '../../../../shared/constants/error-codes';
import { ActiveProfileQuestionsService } from '../../services/active-profile-questions.service';
import { GenerationOriginalSource } from '../enums/generation-original-source.enum';
import type { GenerationSource } from '../interfaces/generation-source.interface';
import type { TailoredContent } from '../../interfaces/resume-extracted-keywords.interface';
import { GENERATION_SOURCE_COLUMNS } from '../constants/generation-detail.constants';

/**
 * Loads one of the caller's generations with the original resume it is
 * compared against. Never selects the PDF's storage key.
 */
@Injectable()
export class GenerationSourceService {
  constructor(
    @InjectRepository(ResumeGeneration)
    private readonly generationRepository: Repository<ResumeGeneration>,
    @InjectRepository(ExtractedResumeContent)
    private readonly extractRepository: Repository<ExtractedResumeContent>,
    private readonly profileQuestions: ActiveProfileQuestionsService,
  ) {}

  /** 404 when the generation doesn't exist or isn't the caller's. */
  async loadOwned(
    generationId: string,
    userId: string,
  ): Promise<GenerationSource> {
    const generation = await this.generationRepository.findOne({
      where: { id: generationId, user_id: userId },
      select: [...GENERATION_SOURCE_COLUMNS],
    });
    if (!generation) {
      throw new NotFoundException(
        'Resume generation not found',
        ERROR_CODES.RESUME_NOT_FOUND,
      );
    }
    return this.withOriginal(generation, userId);
  }

  /**
   * The original is the uploaded resume whose text the tailoring read
   * (`original_content` = that read's text), so its profile questions line
   * up with its bullets. Without it, the content the tailoring saw.
   */
  private async withOriginal(
    generation: ResumeGeneration,
    userId: string,
  ): Promise<GenerationSource> {
    const extract = generation.original_content?.trim()
      ? await this.extractRepository.findOne({
          where: { userId, extractedText: generation.original_content },
          select: ['id', 'structuredContent'],
          order: { createdAt: 'DESC' },
        })
      : null;
    if (extract?.structuredContent) {
      return {
        generation,
        original: extract.structuredContent,
        originalSource: GenerationOriginalSource.RESUME_FILE,
        questions: await this.profileQuestions.findForExtract(
          userId,
          extract.id,
        ),
      };
    }
    const tailoringInput =
      (generation.candidate_content as TailoredContent | null) ?? null;
    const hasTailoringInput = tailoringInput !== null;
    return {
      generation,
      original: tailoringInput,
      originalSource: hasTailoringInput
        ? GenerationOriginalSource.TAILORING_INPUT
        : GenerationOriginalSource.NONE,
      questions: [],
    };
  }
}
