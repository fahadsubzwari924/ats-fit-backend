import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { MoreThanOrEqual, Repository } from 'typeorm';
import { ExtractedResumeContent } from '../../../database/entities/extracted-resume-content.entity';
import { Resume } from '../../../database/entities/resume.entity';
import { QueueMessage } from '../../../database/entities/queue-message.entity';
import { EnrichedResumeProfile } from '../../../database/entities/enriched-resume-profile.entity';
import { QueueMessageStatus } from '../../../shared/enums/queue-message.enum';
import { ERROR_CODES } from '../../../shared/constants/error-codes';
import { NotFoundException } from '../../../shared/exceptions/custom-http-exceptions';
import { ActiveProfileQuestionsService } from '../../resume-tailoring/services/active-profile-questions.service';
import { ResumeProfileEnrichmentService } from '../../resume-tailoring/services/resume-profile-enrichment.service';
import { ResumeReadingMetadata } from '../../resume-tailoring/interfaces/resume-reading.interface';
import { ResumeReadingStage } from '../../resume-tailoring/enums/resume-reading.enum';
import { ResumeEnrichmentStatus } from '../enums/resume-paper.enum';
import {
  ActiveResumePaperResponse,
  ResumePaperEnrichment,
  ResumePaperReading,
} from '../interfaces/resume-paper.interface';
import {
  toPaperFile,
  toPaperStage,
  toResumePaper,
} from '../mappers/resume-paper.mapper';

const ENRICH_PROFILE_JOB = 'enrich_profile';

/**
 * GET /users/resume (O4): the active resume as the screens draw it.
 * Read-only (no usage counters), scoped to the signed-in user, and never
 * returns the storage URL or the raw extracted text.
 */
@Injectable()
export class ActiveResumePaperService {
  constructor(
    @InjectRepository(ExtractedResumeContent)
    private readonly extractRepository: Repository<ExtractedResumeContent>,
    @InjectRepository(Resume)
    private readonly resumeRepository: Repository<Resume>,
    @InjectRepository(QueueMessage)
    private readonly queueMessageRepository: Repository<QueueMessage>,
    private readonly activeQuestions: ActiveProfileQuestionsService,
    private readonly enrichmentService: ResumeProfileEnrichmentService,
  ) {}

  async getActiveResumePaper(
    userId: string,
  ): Promise<ActiveResumePaperResponse> {
    const extract = await this.extractRepository.findOne({
      where: { userId, isActive: true },
      relations: ['queueMessage'],
      order: { createdAt: 'DESC' },
    });
    if (!extract) {
      throw new NotFoundException(
        'No resume uploaded yet',
        ERROR_CODES.RESUME_NOT_FOUND,
      );
    }

    const file = extract.resumeId
      ? await this.resumeRepository.findOne({
          where: { id: extract.resumeId, user: { id: userId } },
        })
      : null;
    const reading: ResumePaperReading = {
      file: toPaperFile(extract, file),
      stage: toPaperStage(extract),
      failureReason:
        extract.queueMessage?.status === QueueMessageStatus.FAILED
          ? ((extract.queueMessage.metadata as ResumeReadingMetadata)
              ?.failureReason ?? null)
          : null,
    };
    if (reading.stage !== ResumeReadingStage.DONE) return reading;

    const [questions, enrichedProfile, enrichmentJob] = await Promise.all([
      this.activeQuestions.findForExtract(userId, extract.id),
      this.enrichmentService.getProfile(userId, extract.id),
      this.queueMessageRepository.findOne({
        where: {
          userId,
          jobType: ENRICH_PROFILE_JOB,
          createdAt: MoreThanOrEqual(extract.createdAt),
        },
        order: { createdAt: 'DESC' },
      }),
    ]);
    return toResumePaper(
      reading,
      extract.structuredContent,
      questions,
      enrichedProfile,
      this.toEnrichment(enrichmentJob, enrichedProfile),
    );
  }

  private toEnrichment(
    latestJob: QueueMessage | null,
    profile: EnrichedResumeProfile | null,
  ): ResumePaperEnrichment {
    return {
      status: this.enrichmentStatus(latestJob?.status, !!profile),
      version: profile?.version ?? null,
      lastEnrichedAt: profile?.lastEnrichedAt ?? null,
    };
  }

  private enrichmentStatus(
    jobStatus: QueueMessageStatus | undefined,
    hasProfile: boolean,
  ): ResumeEnrichmentStatus {
    switch (jobStatus) {
      case QueueMessageStatus.QUEUED:
        return ResumeEnrichmentStatus.QUEUED;
      case QueueMessageStatus.PROCESSING:
      case QueueMessageStatus.RETRYING:
        return ResumeEnrichmentStatus.PROCESSING;
      case QueueMessageStatus.FAILED:
        return ResumeEnrichmentStatus.FAILED;
      default:
        return hasProfile
          ? ResumeEnrichmentStatus.DONE
          : ResumeEnrichmentStatus.NONE;
    }
  }
}
