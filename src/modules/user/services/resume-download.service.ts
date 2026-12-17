import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { S3Service } from '../../../shared/modules/external/services/s3.service';
import { NotFoundException } from '../../../shared/exceptions/custom-http-exceptions';
import { ERROR_CODES } from '../../../shared/constants/error-codes';
import { RESUME_DOWNLOAD } from '../../../shared/constants/resume-download.constants';
import { RESUME_REPLACEMENT } from '../../../shared/constants/resume-replacement.constants';
import { buildAttachmentDisposition } from '../../../shared/utils/content-disposition.util';
import { ResumeFileRepository } from '../repositories/resume-file.repository';
import {
  ResumeDownloadLink,
  StoredResumeFileRef,
} from '../interfaces/resume-download.interface';

const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * Short-lived download links for the user's own resume files. The bucket
 * is private: clients never get the object URL, only a presigned GET that
 * saves the file under its original name. Never log the returned URL.
 */
@Injectable()
export class ResumeDownloadService {
  constructor(
    private readonly files: ResumeFileRepository,
    private readonly s3Service: S3Service,
    private readonly configService: ConfigService,
  ) {}

  async getActiveResumeDownload(
    userId: string,
    now: Date = new Date(),
  ): Promise<ResumeDownloadLink> {
    const file = await this.files.findActiveFile(userId);
    if (!file) {
      throw new NotFoundException(
        'No active resume to download',
        ERROR_CODES.RESUME_NOT_FOUND,
      );
    }
    return this.signDownload(file, now);
  }

  /** Same visibility as the Past resumes list: archived, own, within retention. */
  async getPastResumeDownload(
    userId: string,
    extractId: string,
    now: Date = new Date(),
  ): Promise<ResumeDownloadLink> {
    const archivedSince = new Date(
      now.getTime() - RESUME_REPLACEMENT.ARCHIVE_RETENTION_DAYS * DAY_MS,
    );
    const extract = await this.files.findArchivedExtract(
      userId,
      extractId,
      archivedSince,
    );
    if (!extract) {
      throw new NotFoundException(
        'Past resume not found',
        ERROR_CODES.PAST_RESUME_NOT_FOUND,
      );
    }
    const file = extract.resumeId
      ? await this.files.findFile(userId, extract.resumeId)
      : null;
    if (!file) {
      throw new NotFoundException(
        'The file of this past resume is not available',
        ERROR_CODES.RESUME_FILE_NOT_AVAILABLE,
      );
    }
    return this.signDownload(file, now);
  }

  private async signDownload(
    file: StoredResumeFileRef,
    now: Date,
  ): Promise<ResumeDownloadLink> {
    const expiresIn = RESUME_DOWNLOAD.URL_TTL_SECONDS;
    const url = await this.s3Service.getSignedUrl({
      bucketName: this.configService.get<string>(
        'AWS_S3_CANDIDATES_RESUMES_BUCKET',
      ),
      key: this.s3Service.extractS3KeyFromUrl(file.s3Url),
      expiresIn,
      responseContentDisposition: buildAttachmentDisposition(file.fileName),
    });
    return {
      url,
      expiresAt: new Date(now.getTime() + expiresIn * 1000),
      fileName: file.fileName,
    };
  }
}
