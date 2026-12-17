import { HttpStatus, Injectable } from '@nestjs/common';
import { DataSource, EntityManager, In } from 'typeorm';
import { User } from '../../../database/entities/user.entity';
import { Resume } from '../../../database/entities/resume.entity';
import { ExtractedResumeContent } from '../../../database/entities/extracted-resume-content.entity';
import { ResumeReplacementAudit } from '../../../database/entities/resume-replacement-audit.entity';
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
import {
  OnboardingCurrentResume,
  OnboardingNewFile,
  OnboardingResumeChanges,
  OnboardingResumeSwap,
} from '../interfaces/onboarding-resume.interface';
import { onboardingChangesOf } from '../utils/onboarding-changes.util';
import { assertDifferentResumeFile } from '../policies/different-resume-file.policy';

const LIMIT = RESUME_REPLACEMENT.ONBOARDING_CHANGE_LIMIT;

/**
 * Database side of "use a different file" (O2). The new file goes in
 * first; the previous file and extract are only set aside (inactive, the
 * one-active-resume indexes allow one at a time) and are deleted once the
 * new read is queued, or put back if queueing fails.
 */
@Injectable()
export class OnboardingResumeSwapService {
  constructor(
    private readonly dataSource: DataSource,
    private readonly auditRepo: ResumeReplacementAuditRepository,
  ) {}

  /** Read-only check before uploading, so a refused change stores nothing. */
  async assertCanUpload(userId: string, contentHash: string): Promise<void> {
    await this.checkLimits(this.dataSource.manager, userId, false, contentHash);
  }

  /** Under a lock on the user row, so the change count is exact. */
  swapIn(
    userId: string,
    file: OnboardingNewFile,
    idempotencyKey?: string,
  ): Promise<OnboardingResumeSwap> {
    return this.dataSource.transaction(async (manager) => {
      const { files, extracts, isChange, used } = await this.checkLimits(
        manager,
        userId,
        true,
        file.contentHash,
      );
      const previousFileIds = files.map((previous) => previous.id);
      const previousExtractIds = extracts.map((previous) => previous.id);
      if (previousExtractIds.length > 0) {
        await manager.update(
          ExtractedResumeContent,
          { id: In(previousExtractIds), userId },
          { isActive: false },
        );
      }
      if (previousFileIds.length > 0) {
        await manager.update(
          Resume,
          { id: In(previousFileIds) },
          { isActive: false },
        );
      }

      const newResume = await manager.save(
        manager.create(Resume, {
          ...file,
          isActive: true,
          user: { id: userId } as User,
        }),
      );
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
        newResumeId: newResume.id,
        previousFileIds,
        previousFileUrls: files.map((previous) => previous.s3Url),
        previousExtractIds,
        auditId: audit.id,
        changes: onboardingChangesOf(isChange ? used + 1 : used),
      };
    });
  }

  /** Queueing failed: drop the new file row and bring the previous back. */
  async putBack(userId: string, swap: OnboardingResumeSwap): Promise<void> {
    await this.dataSource.transaction(async (manager) => {
      await manager.delete(Resume, { id: swap.newResumeId });
      if (swap.previousFileIds.length > 0) {
        await manager.update(
          Resume,
          { id: In(swap.previousFileIds) },
          { isActive: true },
        );
      }
      if (swap.previousExtractIds.length > 0) {
        await manager.update(
          ExtractedResumeContent,
          { id: In(swap.previousExtractIds), userId },
          { isActive: true },
        );
      }
    });
  }

  /** The new read is queued: delete the previous extract (its questions and enriched profile go by cascade) and file rows. */
  async removePrevious(
    userId: string,
    swap: OnboardingResumeSwap,
  ): Promise<void> {
    await this.dataSource.transaction(async (manager) => {
      if (swap.previousExtractIds.length > 0) {
        await manager.delete(ExtractedResumeContent, {
          id: In(swap.previousExtractIds),
          userId,
          isActive: false,
        });
      }
      if (swap.previousFileIds.length > 0) {
        await manager.delete(Resume, {
          id: In(swap.previousFileIds),
          isActive: false,
        });
      }
    });
  }

  private async checkLimits(
    manager: EntityManager,
    userId: string,
    lock: boolean,
    contentHash: string,
  ): Promise<OnboardingCurrentResume> {
    const user = await manager.findOne(User, {
      where: { id: userId },
      ...(lock && { lock: { mode: 'pessimistic_write' as const } }),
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
    assertDifferentResumeFile(files, contentHash);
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
        onboardingChangesOf(used),
      );
    }
    return { files, extracts, isChange, used };
  }
}
