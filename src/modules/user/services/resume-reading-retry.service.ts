import { HttpStatus, Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { ExtractedResumeContent } from '../../../database/entities/extracted-resume-content.entity';
import { Resume } from '../../../database/entities/resume.entity';
import { QueueMessageStatus } from '../../../shared/enums/queue-message.enum';
import { ERROR_CODES } from '../../../shared/constants/error-codes';
import { ResumeReplacementErrorCode } from '../../../shared/enums/resume-replacement.enum';
import {
  CustomHttpException,
  InternalServerErrorException,
  NotFoundException,
} from '../../../shared/exceptions/custom-http-exceptions';
import { ResumeQueueService } from '../../resume-tailoring/services/resume-queue.service';
import { ResumeReadingProgressService } from '../../resume-tailoring/services/resume-reading-progress.service';
import { ResumeReadingFailureReason } from '../../resume-tailoring/enums/resume-reading.enum';
import { ResumeReadingMetadata } from '../../resume-tailoring/interfaces/resume-reading.interface';
import { ResumeReadingRetryResult } from '../interfaces/onboarding-resume.interface';
import { ResumeReadingRetryLimitService } from './resume-reading-retry-limit.service';

/**
 * Retry of a read that failed for good (O2): the user's own active extract,
 * only when its queue message is FAILED. The same extract is read again.
 * Capped at 5 retries per user per UTC day (429 with limit, remaining,
 * resetsAt).
 */
@Injectable()
export class ResumeReadingRetryService {
  private readonly logger = new Logger(ResumeReadingRetryService.name);

  constructor(
    @InjectRepository(ExtractedResumeContent)
    private readonly extractRepository: Repository<ExtractedResumeContent>,
    @InjectRepository(Resume)
    private readonly resumeRepository: Repository<Resume>,
    private readonly readingProgress: ResumeReadingProgressService,
    private readonly resumeQueueService: ResumeQueueService,
    private readonly retryLimit: ResumeReadingRetryLimitService,
  ) {}

  async retryFailedRead(
    userId: string,
    extractId: string,
  ): Promise<ResumeReadingRetryResult> {
    const extract = await this.extractRepository.findOne({
      where: { id: extractId, userId, isActive: true },
      relations: ['queueMessage'],
    });
    if (!extract?.queueMessage) {
      throw new NotFoundException(
        'Resume not found',
        ERROR_CODES.RESUME_NOT_FOUND,
      );
    }
    const s3Url = await this.findFileUrl(extract);
    if (!s3Url) {
      throw new NotFoundException(
        'The file of this resume is no longer available. Upload it again.',
        ERROR_CODES.RESUME_FILE_NOT_AVAILABLE,
      );
    }

    const { queueMessage } = extract;
    if (queueMessage.status !== QueueMessageStatus.FAILED) {
      throw this.notFailedError();
    }
    const claim = await this.retryLimit.claim(userId, extract.id);
    const isRequeued = await this.readingProgress.requeueIfFailed(
      queueMessage.id,
    );
    if (!isRequeued) {
      await this.retryLimit.release(
        claim.auditId,
        ResumeReplacementErrorCode.RESUME_READING_NOT_FAILED,
      );
      throw this.notFailedError();
    }

    try {
      await this.resumeQueueService.requeueResumeExtraction({
        queueMessageId: queueMessage.id,
        userId,
        fileName: extract.originalFileName,
        s3Url,
        fileSize: extract.fileSize,
        resumeId: extract.id,
      });
    } catch (error) {
      await this.restoreFailure(extract, error);
      await this.retryLimit.release(
        claim.auditId,
        ERROR_CODES.RESUME_PROCESSING_START_FAILED,
      );
      throw new InternalServerErrorException(
        'Could not start reading your resume again. Try again.',
        ERROR_CODES.RESUME_PROCESSING_START_FAILED,
      );
    }
    return {
      extractId: extract.id,
      status: QueueMessageStatus.QUEUED,
      retries: claim.retries,
    };
  }

  private async findFileUrl(
    extract: ExtractedResumeContent,
  ): Promise<string | null> {
    if (extract.resumeId) {
      const file = await this.resumeRepository.findOne({
        where: { id: extract.resumeId, user: { id: extract.userId } },
      });
      if (file?.s3Url) return file.s3Url;
    }
    const payloadUrl: unknown = extract.queueMessage?.payload?.s3Url;
    return typeof payloadUrl === 'string' && payloadUrl ? payloadUrl : null;
  }

  private notFailedError(): CustomHttpException {
    return new CustomHttpException(
      {
        message: 'Only a resume whose reading failed can be retried.',
        errorCode: ResumeReplacementErrorCode.RESUME_READING_NOT_FAILED,
      },
      HttpStatus.CONFLICT,
    );
  }

  /** Queue rejected the job: put the message back to FAILED with its reason. */
  private async restoreFailure(
    extract: ExtractedResumeContent,
    error: unknown,
  ): Promise<void> {
    const previous = extract.queueMessage.metadata as ResumeReadingMetadata;
    this.logger.error(
      `Retry of extract ${extract.id} could not be queued: ${error instanceof Error ? error.message : 'unknown error'}`,
    );
    await this.readingProgress
      .markFinalFailure(
        extract.queueMessage.id,
        previous?.failureReason ?? ResumeReadingFailureReason.EXTRACTION_FAILED,
        'Retry could not be queued',
        new Date(),
      )
      .catch(() => undefined);
  }
}
