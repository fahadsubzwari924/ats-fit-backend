import { Injectable } from '@nestjs/common';
import { CoverLetterPdfService } from '../../services/cover-letter-pdf.service';
import type { CoverLetterPdf } from '../interfaces/cover-letter-state.interface';
import { CoverLetterStateRepository } from '../repositories/cover-letter-state.repository';
import { currentContent } from '../utils/cover-letter-view.mapper';
import { CoverLetterViewService } from './cover-letter-view.service';

/**
 * GET /resume-tailoring/cover-letter/:id/download: the current letter (the
 * user's edit when there is one) as a PDF dated the download day (Q16).
 * Records the first download for the tracker. No credit.
 */
@Injectable()
export class CoverLetterDownloadService {
  constructor(
    private readonly states: CoverLetterStateRepository,
    private readonly views: CoverLetterViewService,
    private readonly pdf: CoverLetterPdfService,
  ) {}

  async download(
    generationId: string,
    userId: string,
  ): Promise<CoverLetterPdf> {
    const state = await this.views.findWrittenState(generationId, userId);
    const rendered = await this.pdf.renderPdf({
      coverLetter: {
        ...state.written,
        coverLetter: currentContent(state),
      },
      jobPosition: state.jobPosition,
      companyName: state.companyName,
    });
    await this.states.markDownloaded(generationId, userId);
    return rendered;
  }
}
