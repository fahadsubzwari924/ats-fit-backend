import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Resume } from '../../../database/entities/resume.entity';
import { ExtractedResumeContent } from '../../../database/entities/extracted-resume-content.entity';
import { QueueMessageStatus } from '../../../shared/enums/queue-message.enum';
import { RESUME_REPLACEMENT } from '../../../shared/constants/resume-replacement.constants';
import { ResumeReplacementKind } from '../../../shared/enums/resume-replacement.enum';
import { ResumeReplacementAuditRepository } from '../repositories/resume-replacement-audit.repository';
import { OnboardingResumeResult } from '../interfaces/onboarding-resume.interface';

const ONBOARDING_KINDS: ReadonlyArray<ResumeReplacementKind> = [
  ResumeReplacementKind.ONBOARDING_UPLOAD,
  ResumeReplacementKind.ONBOARDING_CHANGE,
];

/**
 * Same Idempotency-Key within the replay window as a succeeded onboarding
 * upload: answer with the current resume instead of uploading (and counting)
 * the file again.
 */
@Injectable()
export class OnboardingResumeReplayService {
  constructor(
    private readonly auditRepo: ResumeReplacementAuditRepository,
    @InjectRepository(Resume)
    private readonly resumeRepository: Repository<Resume>,
    @InjectRepository(ExtractedResumeContent)
    private readonly extractRepository: Repository<ExtractedResumeContent>,
  ) {}

  async findReplay(
    userId: string,
    idempotencyKey?: string,
  ): Promise<OnboardingResumeResult | null> {
    if (!idempotencyKey) return null;
    const previous = await this.auditRepo.findRecentByIdempotencyKey(
      userId,
      idempotencyKey,
      RESUME_REPLACEMENT.IDEMPOTENCY_REPLAY_WINDOW_SECONDS,
    );
    if (!previous?.succeeded || !ONBOARDING_KINDS.includes(previous.kind)) {
      return null;
    }

    const [file, extract, used] = await Promise.all([
      this.resumeRepository.findOne({
        where: { user: { id: userId }, isActive: true },
      }),
      this.extractRepository.findOne({
        where: { userId, isActive: true },
        relations: ['queueMessage'],
        order: { createdAt: 'DESC' },
      }),
      this.auditRepo.countSucceededByKind(
        userId,
        ResumeReplacementKind.ONBOARDING_CHANGE,
      ),
    ]);
    if (!file || !extract) return null;

    const limit = RESUME_REPLACEMENT.ONBOARDING_CHANGE_LIMIT;
    return {
      id: file.id,
      fileName: file.fileName,
      asyncProcessing: {
        processingId: extract.id,
        status: extract.queueMessage?.status ?? QueueMessageStatus.QUEUED,
        message: 'Resume processing initiated',
      },
      onboardingChanges: {
        used,
        limit,
        remaining: Math.max(limit - used, 0),
      },
    };
  }
}
