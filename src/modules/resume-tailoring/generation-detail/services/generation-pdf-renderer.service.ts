import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { User } from '../../../../database/entities/user.entity';
import type { ResumeGeneration } from '../../../../database/entities/resume-generations.entity';
import { PdfGenerationOrchestratorService } from '../../services/pdf-generation-orchestrator.service';
import type { ResumeOptimizationResult } from '../../interfaces/resume-optimization.interface';
import type { TailoredContent } from '../../interfaces/resume-extracted-keywords.interface';
import { countPdfPages } from '../../utils/pdf-page-count.util';
import { GENERATION_RENDER } from '../constants/generation-render.constants';
import type { RenderedGenerationPdf } from '../interfaces/generation-render.interface';

/**
 * Renders a generation's stored tailored content (or the user's version of
 * it, J6) with a template: the same PDF path as tailoring, minus the AI.
 * No credit, no model call.
 */
@Injectable()
export class GenerationPdfRendererService {
  constructor(
    private readonly pdfOrchestrator: PdfGenerationOrchestratorService,
    @InjectRepository(User)
    private readonly userRepository: Repository<User>,
  ) {}

  async render(
    generation: ResumeGeneration,
    templateId: string,
    content = generation.tailored_content as TailoredContent,
  ): Promise<RenderedGenerationPdf> {
    const pdf = await this.pdfOrchestrator.generateOptimizedResumePdf(
      this.asStoredResult(generation, content),
      templateId,
      generation.company_name || GENERATION_RENDER.FALLBACK_COMPANY_NAME,
      generation.job_position || GENERATION_RENDER.FALLBACK_JOB_POSITION,
      await this.accountName(generation.user_id),
    );
    const buffer = Buffer.from(pdf.pdfContent, 'base64');
    return { buffer, pageCount: countPdfPages(buffer) };
  }

  /** The PDF renderer's input, built from what the generation stored. */
  private asStoredResult(
    generation: ResumeGeneration,
    content: TailoredContent,
  ): ResumeOptimizationResult {
    return {
      optimizedContent: content,
      optimizationMetrics: {
        keywordsAdded: generation.keywords_added ?? 0,
        sectionsOptimized: generation.sections_optimized ?? 0,
        achievementsQuantified: generation.achievements_quantified ?? 0,
        skillsAligned: 0,
        confidenceScore: generation.optimization_confidence ?? 0,
      },
      processingMetadata: {
        aiModel: GENERATION_RENDER.RENDER_ONLY_MODEL,
        processingTimeMs: 0,
      },
    };
  }

  /** Same name the original PDF was branded with (the account's name). */
  private async accountName(userId: string): Promise<string> {
    const user = await this.userRepository.findOne({
      where: { id: userId },
      select: ['full_name'],
    });
    return user?.full_name ?? '';
  }
}
