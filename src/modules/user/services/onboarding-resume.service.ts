import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { S3Service } from '../../../shared/modules/external/services/s3.service';
import { InternalServerErrorException } from '../../../shared/exceptions/custom-http-exceptions';
import { ERROR_CODES } from '../../../shared/constants/error-codes';
import { QueueMessageStatus } from '../../../shared/enums/queue-message.enum';
import { ResumeService } from '../../resume-tailoring/services/resume.service';
import { ResumeQueueService } from '../../resume-tailoring/services/resume-queue.service';
import { readResumeFileFacts } from '../../resume-tailoring/utils/resume-file-facts.util';
import { ResumeReplacementAuditRepository } from '../repositories/resume-replacement-audit.repository';
import { OnboardingResumeReplayService } from './onboarding-resume-replay.service';
import { OnboardingResumeSwapService } from './onboarding-resume-swap.service';
import {
  OnboardingResumeRequest,
  OnboardingResumeResult,
  OnboardingResumeSwap,
} from '../interfaces/onboarding-resume.interface';

const PROCESSING_STARTED_MESSAGE = 'Resume processing initiated';

/**
 * "Use a different file" during onboarding (O2, owner decision Q3).
 * Order: store the new file, swap it in (previous file and extract set
 * aside), queue the new read, then delete the previous extract (questions
 * and enriched profile by cascade), rows and S3 object. If anything before
 * the queueing fails, the previous resume stays as it was and the change
 * is not counted. At most 3 changes (`onboarding_change` audit rows); the
 * monthly replace quota is not used.
 */
@Injectable()
export class OnboardingResumeService {
  private readonly logger = new Logger(OnboardingResumeService.name);

  constructor(
    private readonly auditRepo: ResumeReplacementAuditRepository,
    private readonly swapService: OnboardingResumeSwapService,
    private readonly replayService: OnboardingResumeReplayService,
    private readonly resumeService: ResumeService,
    private readonly resumeQueueService: ResumeQueueService,
    private readonly s3Service: S3Service,
    private readonly configService: ConfigService,
  ) {}

  async uploadDuringOnboarding(
    request: OnboardingResumeRequest,
  ): Promise<OnboardingResumeResult> {
    const { userId, file, idempotencyKey } = request;
    const replay = await this.replayService.findReplay(userId, idempotencyKey);
    if (replay) return replay;

    const fileFacts = await readResumeFileFacts(file.buffer);
    await this.swapService.assertCanUpload(userId, fileFacts.contentHash);
    const s3Url = await this.resumeService.storeResumeFile(userId, file);

    let swap: OnboardingResumeSwap;
    try {
      swap = await this.swapService.swapIn(
        userId,
        {
          s3Url,
          fileName: file.originalname,
          fileSize: file.size,
          mimeType: file.mimetype,
          ...fileFacts,
        },
        idempotencyKey,
      );
    } catch (error) {
      await this.deleteStoredFiles([s3Url]);
      throw error;
    }

    const processingId = await this.queueRead(userId, swap, s3Url, file);
    await this.swapService
      .removePrevious(userId, swap)
      .catch((error) =>
        this.logger.error(
          `Could not delete the previous onboarding resume of user ${userId}`,
          error instanceof Error ? error.stack : String(error),
        ),
      );
    await this.deleteStoredFiles(swap.previousFileUrls);
    await this.auditRepo
      .recordOutcome(swap.auditId, {
        succeeded: true,
        failureCode: null,
        newExtractId: processingId,
      })
      .catch(() => undefined);

    return {
      id: swap.newResumeId,
      fileName: file.originalname,
      asyncProcessing: {
        processingId,
        status: QueueMessageStatus.QUEUED,
        message: PROCESSING_STARTED_MESSAGE,
      },
      onboardingChanges: swap.changes,
    };
  }

  /** Queues the new read; on failure puts the previous resume back. */
  private async queueRead(
    userId: string,
    swap: OnboardingResumeSwap,
    s3Url: string,
    file: Express.Multer.File,
  ): Promise<string> {
    try {
      const extract = await this.resumeQueueService.addResumeProcessingJob(
        userId,
        {
          id: swap.newResumeId,
          fileName: file.originalname,
          s3Url,
          fileSize: file.size,
        },
      );
      return extract.id;
    } catch (error) {
      this.logger.error(
        `Could not queue the onboarding resume of user ${userId}; keeping the previous one`,
        error instanceof Error ? error.stack : String(error),
      );
      await this.swapService.putBack(userId, swap);
      await this.deleteStoredFiles([s3Url]);
      await this.auditRepo
        .recordOutcome(swap.auditId, {
          succeeded: false,
          failureCode: ERROR_CODES.RESUME_PROCESSING_START_FAILED,
          newExtractId: null,
        })
        .catch(() => undefined);
      throw new InternalServerErrorException(
        'Could not start processing your resume. Please upload it again.',
        ERROR_CODES.RESUME_PROCESSING_START_FAILED,
      );
    }
  }

  /** Best effort: a leftover object is logged, the user is not blocked. */
  private async deleteStoredFiles(fileUrls: string[]): Promise<void> {
    const bucketName = this.configService.get<string>(
      'AWS_S3_CANDIDATES_RESUMES_BUCKET',
    );
    for (const fileUrl of fileUrls) {
      try {
        await this.s3Service.deleteObject({
          bucketName,
          key: this.s3Service.extractS3KeyFromUrl(fileUrl),
        });
      } catch (error) {
        this.logger.warn(
          `Could not delete an onboarding resume file: ${error instanceof Error ? error.message : 'unknown error'}`,
        );
      }
    }
  }
}
