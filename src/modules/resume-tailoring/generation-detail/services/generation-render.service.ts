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
import type { GenerationRenderResult } from '../interfaces/generation-render.interface';
import { GenerationPdfRendererService } from './generation-pdf-renderer.service';
import { GenerationRenderThrottleService } from './generation-render-throttle.service';

/**
 * POST /resume-tailoring/generations/:id/render (J9, owner decision Q12):
 * the same tailored content in another template. No AI call, no credit.
 * The new PDF replaces the old one only once it is stored; the old object is
 * then deleted best-effort.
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

    const { buffer, pageCount } = await this.renderer.render(
      generation,
      templateId,
    );
    const newKey = await this.pdfStorage.uploadGeneratedPdf(buffer, userId);
    if (!newKey) {
      throw new CustomHttpException(
        {
          message: 'The new PDF could not be saved; your resume is unchanged.',
          errorCode: ERROR_CODES.S3_UPLOAD_FAILED,
        },
        HttpStatus.BAD_GATEWAY,
      );
    }

    await this.replacePdf(generation, newKey, templateId, pageCount);
    return { templateId, pageCount };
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
   * Swaps the key only if no other render changed it meanwhile (409, and our
   * new object is removed), then deletes the old object best-effort.
   */
  private async replacePdf(
    generation: ResumeGeneration,
    newKey: string,
    templateId: string,
    pageCount: number | null,
  ): Promise<void> {
    const oldKey = generation.pdf_s3_key ?? null;
    const update = await this.generationRepository
      .createQueryBuilder()
      .update(ResumeGeneration)
      .set({
        template_id: templateId,
        pdf_s3_key: newKey,
        page_count: pageCount,
      })
      .where('id = :id AND user_id = :userId', {
        id: generation.id,
        userId: generation.user_id,
      })
      .andWhere('pdf_s3_key IS NOT DISTINCT FROM :oldKey', { oldKey })
      .execute();
    if (!update.affected) {
      await this.deleteBestEffort(newKey);
      throw new ConflictException(
        'This resume was changed meanwhile. Reload and try again.',
      );
    }
    if (oldKey && oldKey !== newKey) await this.deleteBestEffort(oldKey);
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
