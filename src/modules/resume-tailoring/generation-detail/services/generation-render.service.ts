import { HttpStatus, Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { ResumeGeneration } from '../../../../database/entities/resume-generations.entity';
import {
  BadRequestException,
  ConflictException,
  CustomHttpException,
  NotFoundException,
} from '../../../../shared/exceptions/custom-http-exceptions';
import { ERROR_CODES } from '../../../../shared/constants/error-codes';
import { S3Service } from '../../../../shared/modules/external/services/s3.service';
import { ResumeTemplateService } from '../../services/resume-templates.service';
import { TailoredResumePdfStorageService } from '../../services/tailored-resume-pdf-storage.service';
import type {
  GenerationRenderResult,
  RenderedGenerationPdf,
  StoredEffectivePdf,
} from '../interfaces/generation-render.interface';
import { GenerationPdfRendererService } from './generation-pdf-renderer.service';
import { GenerationRenderThrottleService } from './generation-render-throttle.service';
import { DecisionPdfService } from './decision-pdf.service';

/**
 * POST /resume-tailoring/generations/:id/render (J9, Q12): the same content
 * in another template, no AI call, no credit; the user's version (J6) too,
 * so decisions are kept. New PDFs replace the old ones only once stored;
 * the old objects are then deleted best-effort.
 */
@Injectable()
export class GenerationRenderService {
  private readonly logger = new Logger(GenerationRenderService.name);

  constructor(
    @InjectRepository(ResumeGeneration)
    private readonly generationRepository: Repository<ResumeGeneration>,
    private readonly templates: ResumeTemplateService,
    private readonly renderer: GenerationPdfRendererService,
    private readonly pdfStorage: TailoredResumePdfStorageService,
    private readonly s3Service: S3Service,
    private readonly throttle: GenerationRenderThrottleService,
    private readonly decisionPdfs: DecisionPdfService,
  ) {}

  async renderWithTemplate(
    generationId: string,
    userId: string,
    templateId: string,
  ): Promise<GenerationRenderResult> {
    await this.throttle.assertCanRender(userId);
    const generation = await this.loadOwned(generationId, userId);
    if (!(await this.templates.validateTemplateExists(templateId))) {
      throw new BadRequestException(
        'That template does not exist',
        ERROR_CODES.RESUME_TEMPLATE_NOT_FOUND,
      );
    }
    if (!generation.tailored_content) {
      throw new ConflictException('This resume has no content to render');
    }

    const rendered = await this.renderer.render(generation, templateId);
    const newKey = await this.pdfStorage.uploadGeneratedPdf(
      rendered.buffer,
      userId,
    );
    if (!newKey) {
      throw new CustomHttpException(
        {
          message: 'The new PDF could not be saved; your resume is unchanged.',
          errorCode: ERROR_CODES.S3_UPLOAD_FAILED,
        },
        HttpStatus.BAD_GATEWAY,
      );
    }
    const effective = await this.renderUsersVersion(
      generation,
      templateId,
      newKey,
    );

    await this.replacePdf(generation, newKey, templateId, rendered, effective);
    const pageCount = effective ? effective.pageCount : rendered.pageCount;
    return { templateId, pageCount };
  }

  /** The user's version in the new template; null without one. */
  private async renderUsersVersion(
    generation: ResumeGeneration,
    templateId: string,
    newKey: string,
  ): Promise<StoredEffectivePdf | null> {
    if (!generation.effective_pdf_s3_key) return null;
    try {
      return await this.decisionPdfs.storeInTemplate(
        generation.id,
        generation.user_id,
        templateId,
      );
    } catch (error) {
      await this.deleteBestEffort(newKey);
      throw error;
    }
  }

  private async loadOwned(
    generationId: string,
    userId: string,
  ): Promise<ResumeGeneration> {
    const generation = await this.generationRepository.findOne({
      where: { id: generationId, user_id: userId },
      select: [
        'id',
        'user_id',
        'tailored_content',
        'pdf_s3_key',
        'effective_pdf_s3_key',
        'decisions_version',
        'company_name',
        'job_position',
        'keywords_added',
        'sections_optimized',
        'achievements_quantified',
        'optimization_confidence',
      ],
    });
    if (!generation) {
      throw new NotFoundException(
        'Resume generation not found',
        ERROR_CODES.RESUME_NOT_FOUND,
      );
    }
    return generation;
  }

  /**
   * Swaps the keys only if no other render or decision changed them
   * meanwhile (409, and our new objects are removed), then deletes the old
   * objects best-effort.
   */
  private async replacePdf(
    generation: ResumeGeneration,
    newKey: string,
    templateId: string,
    rendered: RenderedGenerationPdf,
    effective: StoredEffectivePdf | null,
  ): Promise<void> {
    const oldKey = generation.pdf_s3_key ?? null;
    const oldEffectiveKey = generation.effective_pdf_s3_key ?? null;
    const query = this.generationRepository
      .createQueryBuilder()
      .update(ResumeGeneration)
      .set({
        template_id: templateId,
        pdf_s3_key: newKey,
        page_count: rendered.pageCount,
        ...(oldEffectiveKey
          ? {
              effective_pdf_s3_key: effective?.key ?? null,
              effective_page_count: effective?.pageCount ?? null,
            }
          : {}),
      })
      .where('id = :id AND user_id = :userId', {
        id: generation.id,
        userId: generation.user_id,
      })
      .andWhere('pdf_s3_key IS NOT DISTINCT FROM :oldKey', { oldKey });
    if (oldEffectiveKey) {
      query
        .andWhere(
          'effective_pdf_s3_key IS NOT DISTINCT FROM :oldEffectiveKey',
          {
            oldEffectiveKey,
          },
        )
        .andWhere('decisions_version = :decisionsVersion', {
          decisionsVersion: generation.decisions_version ?? 0,
        });
    }
    const update = await query.execute();
    if (!update.affected) {
      await this.deleteBestEffort(newKey);
      if (effective) await this.deleteBestEffort(effective.key);
      throw new ConflictException(
        'This resume was changed meanwhile. Reload and try again.',
      );
    }
    if (oldKey && oldKey !== newKey) await this.deleteBestEffort(oldKey);
    if (oldEffectiveKey) await this.deleteBestEffort(oldEffectiveKey);
  }

  private async deleteBestEffort(key: string): Promise<void> {
    const bucketName = this.pdfStorage.getBucketForTailoredPdfs();
    if (!bucketName) return;
    try {
      await this.s3Service.deleteObject({ bucketName, key });
    } catch (error) {
      this.logger.warn(
        `Could not delete replaced PDF object: ${(error as Error).message}`,
      );
    }
  }
}
