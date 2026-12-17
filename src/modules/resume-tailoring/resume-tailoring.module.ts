import { Module, forwardRef } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ConfigModule } from '@nestjs/config';
import { APP_INTERCEPTOR } from '@nestjs/core';
import { ResumeTailoringController } from './resume-tailoring.controller';
import {
  ResumeGeneration,
  ResumeTemplate,
  User,
  Resume,
  ExtractedResumeContent,
  QueueMessage,
  TailoringQuestion,
  EnrichedResumeProfile,
  BatchTailoringRun,
  BatchTailoringJob,
} from '../../database/entities';
import { HandlebarsService } from '../../shared/services/handlebars.service';
import {
  ResumeTemplateService,
  ResumeService,
  PromptService,
} from './services';
import { PdfGenerationService } from './services/pdf-generation.service';
import { JobAnalysisService } from './services/job-analysis.service';
import { ResumeContentProcessorService } from './services/resume-content-processor.service';
import { ResumeOptimizerService } from './services/resume-optimizer.service';
import { PdfGenerationOrchestratorService } from './services/pdf-generation-orchestrator.service';
import { ResumeGenerationOrchestratorService } from './services/resume-generation-orchestrator.service';
import { ResumeContentService } from './services/resume-content.service';
import { ResumeValidationService } from './services/resume-validation.service';
import { ResumeQueueService } from './services/resume-queue.service';
import { ResumeProfileEnrichmentService } from './services/resume-profile-enrichment.service';
import { ActiveProfileQuestionsService } from './services/active-profile-questions.service';
import { ProfileQuestionsService } from './services/profile-questions.service';
import { ProfileQuestionSelectionService } from './services/profile-question-selection.service';
import { ProfileQuestionGenerationService } from './services/profile-question-generation.service';
import { ExtractProfileQuestionsRepository } from './repositories/extract-profile-questions.repository';
import { ProfileQuestionsRegenerateLimitService } from './services/profile-questions-regenerate-limit.service';
import { ProfileQuestionsRegenerationService } from './services/profile-questions-regeneration.service';
import { ResumeReplacementAudit } from '../../database/entities/resume-replacement-audit.entity';
import { CoverLetterGenerationService } from './services/cover-letter-generation.service';
import { CoverLetterPdfService } from './services/cover-letter-pdf.service';
import { CoverLetterController } from './cover-letter/cover-letter.controller';
import { CoverLetterStateRepository } from './cover-letter/repositories/cover-letter-state.repository';
import { CoverLetterChecksService } from './cover-letter/services/cover-letter-checks.service';
import { CoverLetterViewService } from './cover-letter/services/cover-letter-view.service';
import { CoverLetterCreditService } from './cover-letter/services/cover-letter-credit.service';
import { CoverLetterWritingService } from './cover-letter/services/cover-letter-writing.service';
import { CoverLetterEditingService } from './cover-letter/services/cover-letter-editing.service';
import { CoverLetterDownloadService } from './cover-letter/services/cover-letter-download.service';
import { TailoredResumePdfStorageService } from './services/tailored-resume-pdf-storage.service';
import { ProfileQuestionsController } from './controllers/profile-questions.controller';
import { BasicInputValidationRule } from './validation/basic-input-validation.rule';
import { UserContextValidationRule } from './validation/user-context-validation.rule';
import { TemplateValidationRule } from './validation/template-validation.rule';
import { FileValidationRule } from './validation/file-validation.rule';
import { ResumeRequirementsValidationRule } from './validation/resume-requirements-validation.rule';
import { TransformUserContextInterceptor } from '../../shared/interceptors/transform-user-context.interceptor';
import { SharedModule } from '../../shared/shared.module';
import { ExternalModule } from '../../shared/modules/external/external.module';
import { RateLimitModule } from '../rate-limit/rate-limit.module';
import { AtsMatchModule } from '../ats-match/ats-match.module';
import { AuthModule } from '../auth/auth.module';
import { QueueModule } from '../queue/queue.module';
import { JobRelevanceModule } from '../job-relevance/job-relevance.module';
import { JobApplicationModule } from '../job-application/job-application.module';
import { RESUME_CONTENT_PROVIDER } from '../../shared/tokens/resume-content-provider.token';
import { ResumeExtractionProcessor } from './processors/resume-extraction.processor';
import { ResumeProfileEnrichmentProcessor } from './processors/resume-profile-enrichment.processor';
import { ChangesDiffProcessor } from './processors/changes-diff.processor';
import { ChangesDiffComputationService } from './services/changes-diff-computation.service';
import { AtsChecksComputationService } from './services/ats-checks-computation.service';
import { BulletsQuantifiedComputationService } from './services/bullets-quantified-computation.service';
import { BulletRelevanceScoringService } from './services/bullet-relevance-scoring.service';
import { ExperienceTechAllowlistService } from './services/experience-tech-allowlist.service';
import { PromptVariantResolverService } from './services/prompt-variant-resolver.service';
import { KeywordMatchScoringService } from './services/keyword-match-scoring.service';
import { MatchScoreClassifierService } from './services/match-score-classifier.service';
import { GenerationSourceService } from './generation-detail/services/generation-source.service';
import { GenerationChangesService } from './generation-detail/services/generation-changes.service';

import { ResumeReadingProgressService } from './services/resume-reading-progress.service';
import { ResumeTextReaderService } from './services/resume-text-reader.service';
import { ResumeOwnerNameService } from './services/resume-owner-name.service';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      ResumeTemplate,
      User,
      ResumeGeneration,
      Resume,
      ExtractedResumeContent,
      QueueMessage,
      TailoringQuestion,
      EnrichedResumeProfile,
      BatchTailoringRun,
      BatchTailoringJob,
      ResumeReplacementAudit,
    ]),
    ConfigModule,
    SharedModule,
    ExternalModule,
    forwardRef(() => RateLimitModule),
    forwardRef(() => AtsMatchModule),
    forwardRef(() => QueueModule),
    forwardRef(() => AuthModule),
    forwardRef(() => JobRelevanceModule),
    JobApplicationModule,
  ],
  providers: [
    ResumeService,
    HandlebarsService,
    ResumeTemplateService,
    PdfGenerationService,
    PromptService,
    ResumeContentService,
    // Interface Provider for Dependency Inversion
    {
      provide: RESUME_CONTENT_PROVIDER,
      useExisting: ResumeContentService,
    },
    // Validation Services
    ResumeValidationService,
    BasicInputValidationRule,
    UserContextValidationRule,
    TemplateValidationRule,
    FileValidationRule,
    ResumeRequirementsValidationRule,
    // V2 Services
    JobAnalysisService,
    ResumeContentProcessorService,
    ResumeOptimizerService,
    PdfGenerationOrchestratorService,
    TailoredResumePdfStorageService,
    ResumeGenerationOrchestratorService,
    ResumeQueueService,
    // Bullet scoring (shared by optimizer + question selection)
    BulletRelevanceScoringService,
    // Tech-substitution guardrail (paired with prompt EXPERIENCE_TECH_LOCK)
    ExperienceTechAllowlistService,
    // Profile enrichment & profile questions
    ProfileQuestionSelectionService,
    ProfileQuestionGenerationService,
    ExtractProfileQuestionsRepository,
    ProfileQuestionsRegenerateLimitService,
    ProfileQuestionsRegenerationService,
    ResumeProfileEnrichmentService,
    ActiveProfileQuestionsService,
    ProfileQuestionsService,
    // Cover Letter Generation
    CoverLetterGenerationService,
    CoverLetterPdfService,
    // Cover letter state, edits, checks and credits (L1–L3)
    CoverLetterStateRepository,
    CoverLetterChecksService,
    CoverLetterViewService,
    CoverLetterCreditService,
    CoverLetterWritingService,
    CoverLetterEditingService,
    CoverLetterDownloadService,
    ResumeExtractionProcessor,
    ResumeReadingProgressService,
    ResumeTextReaderService,
    ResumeOwnerNameService,
    ResumeProfileEnrichmentProcessor,
    ChangesDiffProcessor,
    ChangesDiffComputationService,
    AtsChecksComputationService,
    BulletsQuantifiedComputationService,
    PromptVariantResolverService,
    // Keyword match scoring (3-layer scorer used by orchestrator)
    KeywordMatchScoringService,
    // Match score classifier — BE-side derivation of the canonical
    // MatchScoreBlock (improvementKind, improvementMessage, statusColor).
    MatchScoreClassifierService,
    // One list of changes per generation (J5); also feeds the X-* header
    // counts and the diff endpoint (KB 2).
    GenerationSourceService,
    GenerationChangesService,
    // Interceptors
    {
      provide: APP_INTERCEPTOR,
      useClass: TransformUserContextInterceptor,
    },
  ],
  controllers: [
    ResumeTailoringController,
    CoverLetterController,
    ProfileQuestionsController,
  ],
  exports: [
    ResumeTemplateService,
    ResumeService,
    HandlebarsService,
    PdfGenerationService,
    ResumeContentService,
    // Interface Provider for cross-module usage
    RESUME_CONTENT_PROVIDER,
    // Validation Services
    ResumeValidationService,
    // Services
    JobAnalysisService,
    ResumeContentProcessorService,
    ResumeOptimizerService,
    PdfGenerationOrchestratorService,
    ResumeGenerationOrchestratorService,
    ResumeQueueService,
    ResumeProfileEnrichmentService,
    ResumeReadingProgressService,
    ActiveProfileQuestionsService,
    PromptVariantResolverService,
    KeywordMatchScoringService,
    GenerationSourceService,
    GenerationChangesService,
    // "Edited by you" checks of J6 edits use the tailoring's tool vocabulary.
    ExperienceTechAllowlistService,
    // Account deletion removes tailored PDFs from the same bucket.
    TailoredResumePdfStorageService,
  ],
})
export class ResumeTailoringModule {}
