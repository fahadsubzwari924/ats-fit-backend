import { HttpStatus, Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { DataSource, EntityManager, In } from 'typeorm';
import { User } from '../../../database/entities/user.entity';
import { Resume } from '../../../database/entities/resume.entity';
import { ExtractedResumeContent } from '../../../database/entities/extracted-resume-content.entity';
import { ResumeReplacementAudit } from '../../../database/entities/resume-replacement-audit.entity';
import { S3Service } from '../../../shared/modules/external/services/s3.service';
import {
  CustomHttpException,
  NotFoundException,
  TooManyRequestsException,
} from '../../../shared/exceptions/custom-http-exceptions';
import { ERROR_CODES } from '../../../shared/constants/error-codes';
import { RESUME_REPLACEMENT } from '../../../shared/constants/resume-replacement.constants';
import {
  ResumeReplacementErrorCode,
  ResumeReplacementKind,
} from '../../../shared/enums/resume-replacement.enum';
import { ResumeReplacementAuditRepository } from '../repositories/resume-replacement-audit.repository';
import { ResumeUploadService } from './resume-upload.service';
import { OnboardingResumeReplayService } from './onboarding-resume-replay.service';
import {
  OnboardingResumeChanges,
  OnboardingResumeRemoval,
  OnboardingResumeRequest,
  OnboardingResumeResult,
} from '../interfaces/onboarding-resume.interface';

const LIMIT = RESUME_REPLACEMENT.ONBOARDING_CHANGE_LIMIT;

const changesOf = (used: number): OnboardingResumeChanges => ({
  used,
  limit: LIMIT,
  remaining: Math.max(LIMIT - used, 0),
});

/**
 * "Use a different file" during onboarding (O2, owner decision Q3): the
 * previous upload (file, extract, its questions and enriched profile) is
 * removed and the new file is uploaded and queued like upload-resume.
 * At most 3 changes, counted from `onboarding_change` audit rows; the
 * monthly replace quota is not used.
 */
@Injectable()
export class OnboardingResumeService {
  private readonly logger = new Logger(OnboardingResumeService.name);

  constructor(
    private readonly dataSource: DataSource,
    private readonly auditRepo: ResumeReplacementAuditRepository,
    private readonly resumeUploadService: ResumeUploadService,
    private readonly replayService: OnboardingResumeReplayService,
    private readonly s3Service: S3Service,
    private readonly configService: ConfigService,
  ) {}

  async uploadDuringOnboarding(
    request: OnboardingResumeRequest,
  ): Promise<OnboardingResumeResult> {
    const { userId, file, idempotencyKey } = request;
    const replay = await this.replayService.findReplay(userId, idempotencyKey);
    if (replay) return replay;

    const removal = await this.dataSource.transaction((manager) =>
      this.removeCurrentResume(manager, userId, idempotencyKey),
    );
    await this.deleteStoredFiles(removal.removedFileUrls);

    try {
      const uploaded = await this.resumeUploadService.uploadAndProcess(
        userId,
        file,
      );
      await this.auditRepo.recordOutcome(removal.auditId, {
        succeeded: true,
        failureCode: null,
        newExtractId: uploaded.asyncProcessing.processingId || null,
      });
      return { ...uploaded, onboardingChanges: removal.changes };
    } catch (error) {
      await this.auditRepo
        .recordOutcome(removal.auditId, {
          succeeded: false,
          failureCode: ERROR_CODES.RESUME_PROCESSING_START_FAILED,
          newExtractId: null,
        })
        .catch(() => undefined);
      throw error;
    }
  }

  /**
   * Under a lock on the user row: check onboarding is open and the cap,
   * delete the active file and extract (questions and enriched profile go
   * with it by cascade) and record the attempt, so the count is exact.
   */
  private async removeCurrentResume(
    manager: EntityManager,
    userId: string,
    idempotencyKey?: string,
  ): Promise<OnboardingResumeRemoval> {
    const user = await manager.findOne(User, {
      where: { id: userId },
      lock: { mode: 'pessimistic_write' },
    });
    if (!user) {
      throw new NotFoundException('User not found', ERROR_CODES.USER_NOT_FOUND);
    }
    if (user.onboarding_completed) {
      throw new CustomHttpException(
        {
          message:
            'Onboarding is finished. Use replace-resume to change your resume.',
          errorCode: ResumeReplacementErrorCode.ONBOARDING_ALREADY_COMPLETED,
        },
        HttpStatus.CONFLICT,
      );
    }

    const files = await manager.find(Resume, {
      where: { user: { id: userId }, isActive: true },
    });
    const extracts = await manager.find(ExtractedResumeContent, {
      where: { userId, isActive: true },
      select: ['id'],
    });
    const isChange = files.length > 0 || extracts.length > 0;
    const used = await this.auditRepo.countSucceededByKind(
      userId,
      ResumeReplacementKind.ONBOARDING_CHANGE,
      manager,
    );
    if (isChange && used >= LIMIT) {
      throw new TooManyRequestsException<OnboardingResumeChanges>(
        `You can choose a different file ${LIMIT} times during setup. Finish setup, then replace your resume from My resume.`,
        ResumeReplacementErrorCode.ONBOARDING_RESUME_CHANGE_LIMIT_REACHED,
        undefined,
        changesOf(used),
      );
    }

    if (extracts.length > 0) {
      await manager.delete(ExtractedResumeContent, {
        id: In(extracts.map((extract) => extract.id)),
        userId,
      });
    }
    if (files.length > 0) await manager.remove(files);

    const audit = await manager.save(
      manager.create(ResumeReplacementAudit, {
        userId,
        kind: isChange
          ? ResumeReplacementKind.ONBOARDING_CHANGE
          : ResumeReplacementKind.ONBOARDING_UPLOAD,
        succeeded: true,
        idempotencyKey: idempotencyKey ?? null,
      }),
    );
    return {
      removedFileUrls: files.map((file) => file.s3Url),
      auditId: audit.id,
      changes: changesOf(isChange ? used + 1 : used),
    };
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
          `Could not delete a replaced onboarding file: ${error instanceof Error ? error.message : 'unknown error'}`,
        );
      }
    }
  }
}
