import { Process, Processor } from '@nestjs/bull';
import { Logger } from '@nestjs/common';
import { Job } from 'bull';
import { Repository } from 'typeorm';
import { InjectRepository } from '@nestjs/typeorm';
import { ExtractedResumeContent } from '../../../database/entities/extracted-resume-content.entity';
import { ProfileQuestionGenerationService } from '../services/profile-question-generation.service';
import { ResumeExtractionJobData } from '../interfaces/resume-extraction.interface';
import { TailoredContent } from '../interfaces/resume-extracted-keywords.interface';
import { ProfileQuestionGenerationOutcome } from '../interfaces/profile-question.interface';
import { ProfileQuestionsStatus } from '../enums/profile-questions-status.enum';
import { isFinalBullAttempt } from '../../../shared/utils/bull-attempt.util';
import { ResumeReadingProgressService } from '../services/resume-reading-progress.service';
import { ResumeTextReaderService } from '../services/resume-text-reader.service';
import { ResumeOwnerNameService } from '../services/resume-owner-name.service';
import { ResumeReadingError } from '../exceptions/resume-reading.error';
import {
  ResumeReadingFailureReason,
  ResumeReadingStage,
} from '../enums/resume-reading.enum';

const errorText = (error: unknown): string =>
  error instanceof Error ? error.message : 'Unknown error';

/**
 * Reads an uploaded resume (queue `resume_processing`, job
 * `extract_resume_content`) through named stages (O3):
 * reading_file → finding_roles → spotting_lines → done.
 * The text and structure are saved as soon as they exist; questions follow.
 * A job whose extract was replaced or removed stops without writing (O2,
 * R3): checked before reading, and every write (text + structure,
 * questions) is conditional on the extract still being active.
 */
@Processor('resume_processing')
export class ResumeExtractionProcessor {
  private readonly logger = new Logger(ResumeExtractionProcessor.name);

  constructor(
    @InjectRepository(ExtractedResumeContent)
    private readonly extractedResumeRepository: Repository<ExtractedResumeContent>,
    private readonly readingProgress: ResumeReadingProgressService,
    private readonly textReader: ResumeTextReaderService,
    private readonly ownerName: ResumeOwnerNameService,
    private readonly profileQuestionGenerationService: ProfileQuestionGenerationService,
  ) {}

  @Process('extract_resume_content')
  async handleResumeExtraction(
    job: Job<ResumeExtractionJobData>,
  ): Promise<void> {
    const { queueMessageId, userId, fileName, s3Url, resumeId } = job.data;
    const startedAt = new Date();
    this.logger.log(`Reading resume ${resumeId} for user ${userId}`, {
      queueMessageId,
      jobId: job.id,
    });

    try {
      this.assertJobData(job.data);
      if (!(await this.isStillActive(resumeId, userId))) {
        return this.stopSuperseded(queueMessageId, resumeId);
      }
      let timeline = await this.readingProgress.markAttemptStarted(
        queueMessageId,
        startedAt,
      );

      const extractedText = await this.textReader.readText(s3Url, fileName);
      timeline = await this.readingProgress.markStage(
        queueMessageId,
        timeline,
        ResumeReadingStage.FINDING_ROLES,
      );

      const structuredContent =
        await this.textReader.readStructure(extractedText);
      // Conditional write (R3): a replace that archived the extract while it
      // was being read leaves 0 rows to update, and the job stops.
      const saved = await this.extractedResumeRepository.update(
        { id: resumeId, userId, isActive: true },
        { extractedText, structuredContent },
      );
      if (!saved.affected) {
        return this.stopSuperseded(queueMessageId, resumeId);
      }
      await this.ownerName.fillMissingName(
        userId,
        structuredContent?.contactInfo?.name,
      );
      timeline = await this.readingProgress.markStage(
        queueMessageId,
        timeline,
        ResumeReadingStage.SPOTTING_LINES,
      );

      const questions = await this.generateQuestions(
        userId,
        resumeId,
        structuredContent,
      );
      if (questions.isSuperseded) {
        return this.stopSuperseded(queueMessageId, resumeId);
      }
      await this.readingProgress.markCompleted(
        queueMessageId,
        timeline,
        startedAt,
        {
          success: true,
          resumeId,
          extractedContentSize: extractedText.length,
          hasStructuredContent: Object.keys(structuredContent ?? {}).length > 0,
          questionsTotal: questions.questionsTotal,
          questionsStatus: questions.status,
        },
      );
      this.logger.log(
        `Read resume ${resumeId} in ${Date.now() - startedAt.getTime()}ms`,
      );
    } catch (error) {
      await this.handleFailure(job, error, startedAt);
      throw error;
    }
  }

  /**
   * Bull retries non-final attempts, so the message stays PROCESSING then
   * (KB5). A failure retrying cannot fix (no text, unreadable PDF) ends the
   * job now.
   */
  private async handleFailure(
    job: Job<ResumeExtractionJobData>,
    error: unknown,
    startedAt: Date,
  ): Promise<void> {
    const { queueMessageId, resumeId } = job.data;
    const isRetryable =
      !(error instanceof ResumeReadingError) || error.isRetryable;
    this.logger.error(`Reading resume ${resumeId} failed: ${errorText(error)}`);

    if (!isRetryable) await job.discard();
    if (isRetryable && !isFinalBullAttempt(job)) return;

    const reason =
      error instanceof ResumeReadingError
        ? error.reason
        : ResumeReadingFailureReason.EXTRACTION_FAILED;
    await this.readingProgress.markFinalFailure(
      queueMessageId,
      reason,
      errorText(error),
      startedAt,
    );
  }

  /** The extract still exists and is the user's active one. */
  private async isStillActive(
    extractId: string,
    userId: string,
  ): Promise<boolean> {
    const extract = await this.extractedResumeRepository.findOne({
      where: { id: extractId, userId },
      select: ['id', 'isActive'],
    });
    return !!extract?.isActive;
  }

  private async stopSuperseded(
    queueMessageId: string,
    extractId: string,
  ): Promise<void> {
    this.logger.log(`Extract ${extractId} is no longer active; job stopped`);
    await this.readingProgress.markSuperseded(queueMessageId);
  }

  private assertJobData(data: ResumeExtractionJobData): void {
    const requiredStrings: (keyof ResumeExtractionJobData)[] = [
      'queueMessageId',
      'userId',
      'fileName',
      'resumeId',
      's3Url',
    ];
    for (const field of requiredStrings) {
      if (!data[field] || typeof data[field] !== 'string') {
        throw new Error(
          `Invalid job data: '${field}' is required and must be a non-empty string`,
        );
      }
    }
  }

  /**
   * Question generation never fails the read: an error is recorded as
   * `questionsStatus: failed` (O7) and can be retried with regenerate.
   */
  private async generateQuestions(
    userId: string,
    extractId: string,
    structuredContent: TailoredContent,
  ): Promise<ProfileQuestionGenerationOutcome> {
    try {
      return await this.profileQuestionGenerationService.generateForExtract(
        userId,
        extractId,
        structuredContent,
      );
    } catch (error) {
      this.logger.error(
        `Saving questions failed for extract ${extractId}: ${errorText(error)}`,
      );
      await this.extractedResumeRepository
        .update(
          { id: extractId, userId, isActive: true },
          { questionsStatus: ProfileQuestionsStatus.FAILED },
        )
        .catch(() => undefined);
      return {
        status: ProfileQuestionsStatus.FAILED,
        questionsTotal: 0,
        isSuperseded: false,
      };
    }
  }
}
