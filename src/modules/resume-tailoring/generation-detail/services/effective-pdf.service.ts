import { HttpStatus, Injectable, Logger } from '@nestjs/common';
import type { ResumeGeneration } from '../../../../database/entities/resume-generations.entity';
import {
  BadGatewayException,
  CustomHttpException,
} from '../../../../shared/exceptions/custom-http-exceptions';
import { ERROR_CODES } from '../../../../shared/constants/error-codes';
import { S3Service } from '../../../../shared/modules/external/services/s3.service';
import type { TailoredContent } from '../../interfaces/resume-extracted-keywords.interface';
import { TailoredResumePdfStorageService } from '../../services/tailored-resume-pdf-storage.service';
import { CHANGE_DECISION_MESSAGES } from '../constants/change-decision.constants';
import type { StoredEffectivePdf } from '../interfaces/generation-render.interface';
import { GenerationPdfRendererService } from './generation-pdf-renderer.service';

/**
 * Builds and stores the PDF of the user's version of a tailored resume (J6).
 * No AI call, no credit. A failed render or upload is a 502 and stores
 * nothing, so the caller keeps the old PDF and saves nothing.
 */
@Injectable()
export class EffectivePdfService {
  private readonly logger = new Logger(EffectivePdfService.name);

  constructor(
    private readonly renderer: GenerationPdfRendererService,
    private readonly pdfStorage: TailoredResumePdfStorageService,
    private readonly s3Service: S3Service,
  ) {}

  async store(
    generation: ResumeGeneration,
    content: TailoredContent,
    templateId: string,
  ): Promise<StoredEffectivePdf> {
    const rendered = await this.renderer
      .render(generation, templateId, content)
      .catch((error: Error) => {
        this.logger.warn(
          `Effective PDF render failed for generation ${generation.id}: ${error.message}`,
        );
        throw new BadGatewayException(
          CHANGE_DECISION_MESSAGES.renderFailed,
          ERROR_CODES.RESUME_RENDER_FAILED,
        );
      });
    const key = await this.pdfStorage.uploadGeneratedPdf(
      rendered.buffer,
      generation.user_id,
    );
    if (!key) {
      throw new CustomHttpException(
        {
          message: CHANGE_DECISION_MESSAGES.storeFailed,
          errorCode: ERROR_CODES.S3_UPLOAD_FAILED,
        },
        HttpStatus.BAD_GATEWAY,
      );
    }
    return { key, pageCount: rendered.pageCount };
  }

  /** Removes a PDF no row points to any more; a failure is only logged. */
  async deleteBestEffort(key: string | null | undefined): Promise<void> {
    const bucketName = this.pdfStorage.getBucketForTailoredPdfs();
    if (!key || !bucketName) return;
    try {
      await this.s3Service.deleteObject({ bucketName, key });
    } catch (error) {
      this.logger.warn(
        `Could not delete replaced PDF object: ${(error as Error).message}`,
      );
    }
  }
}
