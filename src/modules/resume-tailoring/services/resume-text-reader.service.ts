import { Injectable } from '@nestjs/common';
import { ResumeService } from './resume.service';
import { TailoredContent } from '../interfaces/resume-extracted-keywords.interface';
import { ResumeReadingError } from '../exceptions/resume-reading.error';
import { ResumeReadingFailureReason } from '../enums/resume-reading.enum';
import { MIN_READABLE_RESUME_TEXT_CHARS } from '../constants/resume-reading.constants';
import { MimeTypes } from '../../../shared/constants/mime-types.enum';

const errorText = (error: unknown): string =>
  error instanceof Error ? error.message : 'Unknown error';

/**
 * The two reading steps that can fail for different reasons, each turned
 * into a ResumeReadingError with the reason the user sees (O3).
 */
@Injectable()
export class ResumeTextReaderService {
  constructor(private readonly resumeService: ResumeService) {}

  /** Download + text extraction (stage `reading_file`). */
  async readText(s3Url: string, fileName: string): Promise<string> {
    let fileBuffer: Buffer;
    try {
      fileBuffer = await this.resumeService.getResumeBufferFromS3(s3Url);
    } catch (error) {
      throw new ResumeReadingError(
        ResumeReadingFailureReason.STORAGE_ERROR,
        `Could not read the file from storage: ${errorText(error)}`,
      );
    }

    let text: string;
    try {
      text = await this.resumeService.extractTextFromResume(
        this.toUploadedFile(fileName, fileBuffer),
      );
    } catch (error) {
      // Retryable: pdf-parse can fail on the first parse in a fresh process
      // and succeed on the next attempt.
      throw new ResumeReadingError(
        ResumeReadingFailureReason.EXTRACTION_FAILED,
        `Could not read the PDF: ${errorText(error)}`,
      );
    }

    if (this.countReadableChars(text) < MIN_READABLE_RESUME_TEXT_CHARS) {
      throw new ResumeReadingError(
        ResumeReadingFailureReason.NO_TEXT,
        'The PDF has no readable text (scanned or image-only)',
        false,
      );
    }
    return text;
  }

  /** AI structured extraction (stage `finding_roles`). */
  async readStructure(text: string): Promise<TailoredContent> {
    try {
      return await this.resumeService.extractStructuredContentFromResume(text);
    } catch (error) {
      throw new ResumeReadingError(
        ResumeReadingFailureReason.EXTRACTION_FAILED,
        errorText(error),
      );
    }
  }

  private countReadableChars(text: string | null | undefined): number {
    return (text ?? '').replace(/\s/g, '').length;
  }

  private toUploadedFile(
    fileName: string,
    buffer: Buffer,
  ): Express.Multer.File {
    return {
      fieldname: 'resumeFile',
      originalname: fileName,
      encoding: '7bit',
      mimetype: MimeTypes.PDF,
      buffer,
      size: buffer.length,
      stream: null,
      destination: '',
      filename: '',
      path: '',
    };
  }
}
