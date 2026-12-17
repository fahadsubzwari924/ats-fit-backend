import { shownMatchScoreAfter } from '../../../shared/utils/shown-match-score.util';
import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { FindOptionsWhere, Repository } from 'typeorm';
import { JobApplication } from '../../../database/entities/job-application.entity';
import { JobApplicationInterview } from '../../../database/entities/job-application-interview.entity';
import { JobApplicationNote } from '../../../database/entities/job-application-note.entity';
import { JobApplicationEvent } from '../../../database/entities/job-application-event.entity';
import { ResumeGeneration } from '../../../database/entities/resume-generations.entity';
import { findOwnedJobOrThrow } from '../utils/find-owned-job';
import { buildStatusEvents } from '../utils/job-timeline-status-events.builder';
import {
  buildGenerationEvents,
  buildInterviewEvents,
  buildNoteEvents,
  buildUpdateEvent,
  sortTimelineEvents,
} from '../utils/job-timeline-events.builder';
import type {
  IJobTimeline,
  IJobTimelineGeneration,
} from '../interfaces/job-timeline.interface';

/**
 * A job's timeline (T5): status history (with effective dates), interviews
 * and their reminders, generations ("Tailored 75 → 94"), PDF downloads,
 * cover letters written and downloaded,
 * notes and the user's own updates. Owner only; five small queries.
 */
@Injectable()
export class JobApplicationTimelineService {
  constructor(
    @InjectRepository(JobApplication)
    private readonly jobApplicationRepository: Repository<JobApplication>,
    @InjectRepository(JobApplicationInterview)
    private readonly interviewRepository: Repository<JobApplicationInterview>,
    @InjectRepository(JobApplicationNote)
    private readonly noteRepository: Repository<JobApplicationNote>,
    @InjectRepository(JobApplicationEvent)
    private readonly eventRepository: Repository<JobApplicationEvent>,
    @InjectRepository(ResumeGeneration)
    private readonly generationRepository: Repository<ResumeGeneration>,
  ) {}

  async getTimeline(
    jobApplicationId: string,
    userId: string,
  ): Promise<IJobTimeline> {
    const job = await findOwnedJobOrThrow(
      this.jobApplicationRepository,
      jobApplicationId,
      userId,
    );
    const byJob = { job_application_id: job.id };
    const [interviews, notes, updates, generations] = await Promise.all([
      this.interviewRepository.find({ where: byJob }),
      this.noteRepository.find({ where: { ...byJob, user_id: userId } }),
      this.eventRepository.find({ where: { ...byJob, user_id: userId } }),
      this.findGenerations(job, userId),
    ]);
    return {
      jobApplicationId: job.id,
      events: sortTimelineEvents([
        ...buildStatusEvents(job),
        ...buildGenerationEvents(generations),
        ...buildInterviewEvents(interviews),
        ...buildNoteEvents(notes),
        ...updates.map(buildUpdateEvent),
      ]),
    };
  }

  /**
   * Generations made for the job (J1 link) plus its latest one, which older
   * rows only reference through `resume_generation_id`.
   */
  private async findGenerations(
    job: JobApplication,
    userId: string,
  ): Promise<IJobTimelineGeneration[]> {
    const where: FindOptionsWhere<ResumeGeneration>[] = [
      { user_id: userId, job_application_id: job.id },
    ];
    if (job.resume_generation_id) {
      where.push({ user_id: userId, id: job.resume_generation_id });
    }
    const generations = await this.generationRepository.find({
      where,
      select: [
        'id',
        'created_at',
        'matchScoreBefore',
        'matchScoreAfter',
        'effectiveMatchScoreAfter',
        'pdf_downloaded_at',
        'cover_letter_generated_at',
        'cover_letter_downloaded_at',
      ],
    });
    return generations.map((generation) => ({
      id: generation.id,
      createdAt: generation.created_at,
      matchScoreBefore: generation.matchScoreBefore ?? null,
      matchScoreAfter: shownMatchScoreAfter(generation),
      pdfDownloadedAt: generation.pdf_downloaded_at ?? null,
      coverLetterGeneratedAt: generation.cover_letter_generated_at ?? null,
      coverLetterDownloadedAt: generation.cover_letter_downloaded_at ?? null,
    }));
  }
}
