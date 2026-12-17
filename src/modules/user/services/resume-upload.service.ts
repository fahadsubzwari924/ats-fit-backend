import { Injectable, Logger } from '@nestjs/common';
import { ResumeService } from '../../resume-tailoring/services/resume.service';
import { ResumeQueueService } from '../../resume-tailoring/services/resume-queue.service';
import { Resume } from '../../../database/entities/resume.entity';
import { InternalServerErrorException } from '../../../shared/exceptions/custom-http-exceptions';
import { ERROR_CODES } from '../../../shared/constants/error-codes';
import { QueueMessageStatus } from '../../../shared/enums/queue-message.enum';
import { UploadedResumeResult } from '../interfaces/resume-upload.interface';

/**
 * First resume upload: store the file, then start extraction (which also
 * generates the onboarding profile questions). The two succeed together or
 * the upload is rolled back, so a user is never left with a resume that is
 * never processed and blocks the next upload (one-resume rule).
 */
@Injectable()
export class ResumeUploadService {
  private readonly logger = new Logger(ResumeUploadService.name);

  constructor(
    private readonly resumeService: ResumeService,
    private readonly resumeQueueService: ResumeQueueService,
  ) {}

  async uploadAndProcess(
    userId: string,
    resumeFile: Express.Multer.File,
  ): Promise<UploadedResumeResult> {
    const resume = await this.resumeService.uploadUserResume(
      userId,
      resumeFile,
    );

    try {
      const extract = await this.resumeQueueService.addResumeProcessingJob(
        userId,
        {
          id: resume.id,
          fileName: resume.fileName,
          s3Url: resume.s3Url,
          fileSize: resume.fileSize,
        },
      );
      return {
        id: resume.id,
        fileName: resume.fileName,
        s3Url: resume.s3Url,
        asyncProcessing: {
          processingId: extract.id,
          status: extract.queueMessage?.status || QueueMessageStatus.QUEUED,
          message: 'Resume processing initiated',
        },
      };
    } catch (error) {
      this.logger.error(
        `Could not start processing for resume ${resume.id} of user ${userId}; rolling back upload`,
        error instanceof Error ? error.stack : String(error),
      );
      await this.rollbackUpload(resume);
      throw new InternalServerErrorException(
        'Could not start processing your resume. Please upload it again.',
        ERROR_CODES.RESUME_PROCESSING_START_FAILED,
      );
    }
  }

  /** Removes the stored resume (row + S3 object) so the user can retry. */
  private async rollbackUpload(resume: Resume): Promise<void> {
    try {
      await this.resumeService.deleteResume(resume.id);
    } catch (rollbackError) {
      this.logger.error(
        `Rollback of resume ${resume.id} failed; user may be blocked from re-uploading`,
        rollbackError instanceof Error
          ? rollbackError.stack
          : String(rollbackError),
      );
    }
  }
}
