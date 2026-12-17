import { Module, forwardRef } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { User } from '../../database/entities/user.entity';
import { Resume } from '../../database/entities/resume.entity';
import { QueueMessage } from '../../database/entities/queue-message.entity';
import { ExtractedResumeContent } from '../../database/entities/extracted-resume-content.entity';
import { UserSubscription } from '../../database/entities/user-subscription.entity';
import { ResumeReplacementAudit } from '../../database/entities/resume-replacement-audit.entity';
import { TailoringQuestion } from '../../database/entities/tailoring-session.entity';
import { UserService } from './user.service';
import { UserController } from './user.controller';
import { PastResumesController } from './controllers/past-resumes.controller';
import { PastResumesService } from './services/past-resumes.service';
import { PastResumeRepository } from './repositories/past-resume.repository';
import { ActiveResumeController } from './controllers/active-resume.controller';
import { ResumeDownloadService } from './services/resume-download.service';
import { ResumeFileRepository } from './repositories/resume-file.repository';
import { ResumeContentService } from '../resume-tailoring/services/resume-content.service';
import { ResumeTailoringModule } from '../resume-tailoring/resume-tailoring.module';
import { AuthModule } from '../auth/auth.module';
import { RateLimitModule } from '../rate-limit/rate-limit.module';
import { QueueModule } from '../queue/queue.module';
import { BetaAccessModule } from '../beta-access/beta-access.module';
import { ExternalModule } from '../../shared/modules/external/external.module';
import { ResumeReplacementAuditRepository } from './repositories/resume-replacement-audit.repository';
import { ReplacementQuotaService } from './services/replacement-quota.service';
import { ReplaceResumeService } from './services/replace-resume.service';
import { RestoreArchivedResumeService } from './services/restore-archived-resume.service';
import { ResumeUploadService } from './services/resume-upload.service';
import { AccountPlanSummaryService } from './services/account-plan-summary.service';
import { ArchivePurgeService } from '../../shared/services/archive-purge.service';
import { OnboardingController } from './controllers/onboarding.controller';
import { OnboardingProgressService } from './services/onboarding-progress.service';
import { AccountProfileController } from './controllers/account-profile.controller';
import { AccountProfileService } from './services/account-profile.service';
import { ResumeReadingController } from './controllers/resume-reading.controller';
import { OnboardingResumeService } from './services/onboarding-resume.service';
import { OnboardingResumeReplayService } from './services/onboarding-resume-replay.service';
import { OnboardingResumeSwapService } from './services/onboarding-resume-swap.service';
import { ResumeReadingRetryService } from './services/resume-reading-retry.service';
import { ResumeReadingRetryLimitService } from './services/resume-reading-retry-limit.service';
import { ActiveResumePaperService } from './services/active-resume-paper.service';
import { AccountDeletionController } from './controllers/account-deletion.controller';
import { AccountDeletionService } from './services/account-deletion.service';
import { UserErasureService } from './services/user-erasure.service';
import { AccountFilePurgeService } from './services/account-file-purge.service';
import { AccountDeletedEmailService } from './services/account-deleted-email.service';
import { PausedProCancellationService } from './services/paused-pro-cancellation.service';
import { CreemService } from '../subscription/externals/services/creem.service';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      User,
      Resume,
      QueueMessage,
      ExtractedResumeContent,
      UserSubscription,
      ResumeReplacementAudit,
      TailoringQuestion,
    ]),
    forwardRef(() => ResumeTailoringModule),
    forwardRef(() => AuthModule),
    forwardRef(() => RateLimitModule),
    QueueModule,
    BetaAccessModule,
    ExternalModule,
  ],
  controllers: [
    UserController,
    PastResumesController,
    ActiveResumeController,
    OnboardingController,
    AccountProfileController,
    AccountDeletionController,
    ResumeReadingController,
  ],
  providers: [
    UserService,
    AccountPlanSummaryService,
    ResumeContentService,
    ResumeReplacementAuditRepository,
    ReplacementQuotaService,
    ReplaceResumeService,
    RestoreArchivedResumeService,
    ArchivePurgeService,
    ResumeUploadService,
    PastResumesService,
    PastResumeRepository,
    ResumeDownloadService,
    ResumeFileRepository,
    OnboardingProgressService,
    AccountProfileService,
    OnboardingResumeService,
    OnboardingResumeReplayService,
    OnboardingResumeSwapService,
    ResumeReadingRetryService,
    ResumeReadingRetryLimitService,
    ActiveResumePaperService,
    AccountDeletionService,
    UserErasureService,
    AccountFilePurgeService,
    AccountDeletedEmailService,
    PausedProCancellationService,
    // Own instance: SubscriptionModule imports UserModule, so importing it
    // back would be circular. CreemService holds only a lazy SDK client.
    CreemService,
  ],
  exports: [UserService],
})
export class UserModule {}
