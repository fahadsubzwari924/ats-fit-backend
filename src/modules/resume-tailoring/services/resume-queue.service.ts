import { Injectable, Logger } from '@nestjs/common';
import { InjectQueue } from '@nestjs/bull';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Job, Queue } from 'bull';
import { ExtractedResumeContent } from '../../../database/entities/extracted-resume-content.entity';
import { QueueMessage } from '../../../database/entities/queue-message.entity';
import {
  QueueMessagePriority,
  QueueMessageStatus,
} from '../../../shared/enums/queue-message.enum';
import {
  ResumeExtractionJobData,
  ProfileEnrichmentJobData,
  ChangesDiffJobData,
  StoredResumeFile,
} from '../interfaces/resume-extraction.interface';
import { FileUtil } from '../../../shared/utils/file.util';
import { ResumeContentService } from './resume-content.service';
import { v4 as uuidv4 } from 'uuid';
import { QueueService } from '../../queue/queue.service';
import {
  PENDING_ENRICHMENT_JOB_STATES,
  profileEnrichmentJobId,
} from '../constants/profile-enrichment-queue.constants';
import { RESUME_EXTRACTION_JOB_OPTIONS } from '../constants/resume-reading.constants';

/**
 * Resume Queue Service
 *
 * Domain-specific service for resume queue operations.
 * Handles resume extraction job creation with business logic.
 *
 * Follows Domain-Driven Design:
 * - Domain logic stays in domain module
 * - Uses infrastructure (QueueService) for queue tracking
 * - Encapsulates resume-specific queue operations
 */
@Injectable()
export class ResumeQueueService {
  private readonly logger = new Logger(ResumeQueueService.name);

  constructor(
    @InjectQueue('resume_processing')
    private readonly resumeProcessingQueue: Queue<ResumeExtractionJobData>,
    @InjectQueue('profile_enrichment')
    private readonly profileEnrichmentQueue: Queue<ProfileEnrichmentJobData>,
    @InjectQueue('changes_diff')
    private readonly changesDiffQueue: Queue<ChangesDiffJobData>,
    @InjectRepository(QueueMessage)
    private readonly queueMessageRepository: Repository<QueueMessage>,
    private readonly resumeContentService: ResumeContentService,
    private readonly queueService: QueueService,
  ) {}

  /**
   * Add resume processing job with proper queue tracking. The extract is
   * linked to the file it is read from (`resumeId`) and keeps its size.
   */
  async addResumeProcessingJob(
    userId: string,
    storedFile: StoredResumeFile,
  ): Promise<ExtractedResumeContent> {
    const { fileName, s3Url } = storedFile;
    const fileHash = FileUtil.generateFileHash(Buffer.from(fileName + s3Url));
    const preGeneratedId = uuidv4();

    // Check if this file has already been processed using ResumeContentService
    const existingContent =
      await this.resumeContentService.findExistingByFileHash(userId, fileHash);

    if (existingContent) {
      this.logger.log(
        `Resume with hash ${fileHash} already exists for user ${userId}`,
      );
      return existingContent;
    }

    // Create queue message for tracking
    const queueMessage = await this.queueService.createQueueJob({
      queueName: 'resume_processing',
      jobType: 'extract_resume_content',
      userId,
      entityName: 'extracted_resume_content',
      entityId: preGeneratedId,
      payload: {
        fileName,
        fileHash,
        s3Url,
      },
      priority: QueueMessagePriority.NORMAL,
      metadata: {
        originalFileName: fileName,
        fileHash,
      },
    });

    // Create business entity using ResumeContentService
    const savedRecord =
      await this.resumeContentService.createExtractedResumeRecord({
        id: preGeneratedId,
        userId,
        queueMessageId: queueMessage.id,
        originalFileName: fileName,
        fileSize: storedFile.fileSize,
        fileHash,
        resumeId: storedFile.id,
      });

    // Add job to Bull queue with queue message ID. If Bull rejects it, remove
    // the content-less extract so no "queued forever" resume is left behind.
    let job: Job<ResumeExtractionJobData>;
    try {
      job = await this.resumeProcessingQueue.add(
        'extract_resume_content',
        {
          queueMessageId: queueMessage.id,
          userId,
          fileName,
          s3Url,
          fileSize: savedRecord.fileSize,
          resumeId: savedRecord.id,
        },
        RESUME_EXTRACTION_JOB_OPTIONS,
      );
    } catch (enqueueError) {
      await this.discardUnqueuedExtraction(
        userId,
        savedRecord.id,
        queueMessage.id,
        enqueueError,
      );
      throw enqueueError;
    }

    this.logger.log(
      `Added resume processing job ${job.id} for user ${userId}, file: ${fileName}`,
      {
        queueMessageId: queueMessage.id,
        resumeId: savedRecord.id,
        correlationId: queueMessage.correlationId,
      },
    );

    return savedRecord;
  }

  /**
   * Queues another read of an existing extract (manual retry of a failed
   * read). The caller resets the queue message first.
   */
  async requeueResumeExtraction(
    jobData: ResumeExtractionJobData,
  ): Promise<void> {
    const job = await this.resumeProcessingQueue.add(
      'extract_resume_content',
      jobData,
      RESUME_EXTRACTION_JOB_OPTIONS,
    );
    this.logger.log(
      `Re-queued resume extraction ${jobData.resumeId} as job ${job.id}`,
    );
  }

  private async discardUnqueuedExtraction(
    userId: string,
    extractId: string,
    queueMessageId: string,
    enqueueError: unknown,
  ): Promise<void> {
    const errorDetails =
      enqueueError instanceof Error ? enqueueError.message : 'Unknown error';
    try {
      await this.resumeContentService.deleteExtractedResume(extractId, userId);
      await this.queueService.updateQueueMessageStatus(
        queueMessageId,
        QueueMessageStatus.FAILED,
        { errorDetails },
      );
    } catch (cleanupError) {
      this.logger.error(
        `Cleanup of unqueued extraction ${extractId} failed`,
        cleanupError instanceof Error
          ? cleanupError.stack
          : String(cleanupError),
      );
    }
  }

  /**
   * Enqueue a profile enrichment job for the given user.
   * Called when all profile questions are answered and on explicit "complete".
   * Only one enrichment job per user may be queued or running: a request made
   * while one is pending is skipped (that job reads the latest answers when it
   * starts). Returns true when a job was queued, false when skipped.
   */
  async addProfileEnrichmentJob(userId: string): Promise<boolean> {
    const jobId = profileEnrichmentJobId(userId);
    if (await this.hasPendingEnrichmentJob(jobId)) {
      this.logger.log(
        `Profile enrichment already pending for user ${userId}; skipping`,
      );
      return false;
    }

    const queueMessage = await this.queueService.createQueueJob({
      queueName: 'profile_enrichment',
      jobType: 'enrich_profile',
      userId,
      payload: { userId },
      priority: QueueMessagePriority.NORMAL,
    });

    const job = await this.profileEnrichmentQueue.add(
      'enrich_profile',
      { queueMessageId: queueMessage.id, userId },
      {
        jobId,
        priority: 1,
        delay: 0,
        attempts: 2,
        backoff: {
          type: 'exponential',
          delay: 3000,
        },
      },
    );

    this.logger.log(
      `Enqueued profile enrichment job ${job.id} for user ${userId}`,
      {
        queueMessageId: queueMessage.id,
        correlationId: queueMessage.correlationId,
      },
    );
    return true;
  }

  /**
   * True when the user's enrichment job is still queued or running. A finished
   * job keeps its id in Redis, so it is removed to let the next one reuse it.
   */
  private async hasPendingEnrichmentJob(jobId: string): Promise<boolean> {
    const existingJob = await this.profileEnrichmentQueue.getJob(jobId);
    if (!existingJob) return false;

    const state = await existingJob.getState();
    if (PENDING_ENRICHMENT_JOB_STATES.includes(state)) return true;

    await existingJob.remove();
    return false;
  }

  /**
   * Enqueue a changes diff computation job after resume generation.
   * Runs in the background so users get their PDF without waiting.
   */
  async addChangesDiffJob(
    params: Omit<ChangesDiffJobData, 'queueMessageId'>,
  ): Promise<void> {
    const queueMessage = await this.queueService.createQueueJob({
      queueName: 'changes_diff',
      jobType: 'compute_changes_diff',
      userId: params.userId,
      entityName: 'resume_generations',
      entityId: params.resumeGenerationId,
      payload: {
        resumeGenerationId: params.resumeGenerationId,
      },
      priority: QueueMessagePriority.NORMAL,
    });

    const job = await this.changesDiffQueue.add(
      'compute_changes_diff',
      {
        queueMessageId: queueMessage.id,
        ...params,
      },
      {
        priority: 1,
        delay: 0,
        attempts: 2,
        backoff: {
          type: 'exponential',
          delay: 2000,
        },
      },
    );

    this.logger.log(
      `Enqueued changes diff job ${job.id} for resume generation ${params.resumeGenerationId}`,
      {
        queueMessageId: queueMessage.id,
        correlationId: queueMessage.correlationId,
      },
    );
  }
}
