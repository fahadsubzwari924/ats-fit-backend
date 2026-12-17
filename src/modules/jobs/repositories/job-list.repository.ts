import { shownMatchScoreAfterSql } from '../../../shared/utils/shown-match-score.util';
import { Injectable } from '@nestjs/common';
import { InjectDataSource, InjectRepository } from '@nestjs/typeorm';
import { DataSource, Repository } from 'typeorm';
import { JobApplication } from '../../../database/entities/job-application.entity';
import { ResumeGeneration } from '../../../database/entities/resume-generations.entity';
import {
  ACTIVE_BATCH_JOB_STATES,
  ACTIVE_RUN_MAX_AGE_MINUTES,
  ACTIVE_BATCH_RUN_STATUSES,
  LATEST_NOTE_PREVIEW_LENGTH,
} from '../constants/job-list.constants';
import {
  ACTIVE_RUNS_SQL,
  INTERVIEW_SUMMARIES_SQL,
  NOTE_SUMMARIES_SQL,
  scopeCondition,
} from './job-list.sql';
import type { JobListScope } from '../interfaces/job-list-filters.interface';
import type {
  JobActiveRunRow,
  JobInterviewRow,
  JobListRow,
  JobNoteRow,
} from '../interfaces/job-list-source-rows.interface';
import type {
  JobInterviewSummary,
  JobNoteSummary,
} from '../interfaces/job-list-item.interface';

/**
 * Read queries behind `GET /jobs`. Never selects big text columns
 * (descriptions, resume content, cover letter text).
 */
@Injectable()
export class JobListRepository {
  constructor(
    @InjectRepository(JobApplication)
    private readonly jobRepository: Repository<JobApplication>,
    @InjectRepository(ResumeGeneration)
    private readonly generationRepository: Repository<ResumeGeneration>,
    @InjectDataSource() private readonly dataSource: DataSource,
  ) {}

  /** Light projection of the user's jobs with the latest generation joined. */
  async findJobRows(
    userId: string,
    scope: JobListScope,
  ): Promise<JobListRow[]> {
    const query = this.jobRepository
      .createQueryBuilder('ja')
      .leftJoin(
        ResumeGeneration,
        'rg',
        'rg.id = ja.resume_generation_id AND rg.user_id = ja.user_id::text',
      )
      .select('ja.id', 'id')
      .addSelect('ja.job_position', 'jobPosition')
      .addSelect('ja.company_name', 'companyName')
      .addSelect('ja.job_url', 'jobUrl')
      .addSelect('ja.work_mode', 'workMode')
      .addSelect('ja.job_location', 'location')
      .addSelect('ja.status', 'status')
      .addSelect('ja.created_at', 'createdAt')
      .addSelect('ja.updated_at', 'updatedAt')
      .addSelect('ja.applied_at', 'appliedAt')
      .addSelect('ja.follow_up_date', 'followUpDate')
      .addSelect('ja.decision_deadline', 'decisionDeadline')
      .addSelect('ja.application_deadline', 'applicationDeadline')
      .addSelect('ja.archived_at', 'archivedAt')
      .addSelect(`(ja.fit_result->>'score')::float`, 'fitScore')
      .addSelect(`ja.fit_result->>'verdict'`, 'fitVerdict')
      .addSelect(`ja.fit_result->>'engine'`, 'fitEngine')
      .addSelect(
        `ja.fit_result->'dimensions'->'techStack'->>'label'`,
        'fitTechStackLabel',
      )
      .addSelect('rg.id', 'generationId')
      .addSelect('rg.created_at', 'generationCreatedAt')
      .addSelect('rg.template_id', 'generationTemplateId')
      .addSelect('rg.match_score_before', 'matchScoreBefore')
      .addSelect(shownMatchScoreAfterSql('rg'), 'matchScoreAfter')
      .addSelect('(rg.cover_letter IS NOT NULL)', 'hasCoverLetter')
      .addSelect('rg.pdf_downloaded_at', 'pdfDownloadedAt')
      .addSelect('rg.cover_letter_generated_at', 'coverLetterGeneratedAt')
      .addSelect('rg.cover_letter_downloaded_at', 'coverLetterDownloadedAt')
      .where('ja.user_id = :userId', { userId });
    if (!scope.includeArchived) query.andWhere('ja.archived_at IS NULL');
    if (scope.jobId) query.andWhere('ja.id = :jobId', { jobId: scope.jobId });
    return query.getRawMany<JobListRow>();
  }

  /** Next upcoming and last past interview per job, in one grouped query. */
  async findInterviewSummaries(
    userId: string,
    scope: JobListScope,
    now: Date,
  ): Promise<Map<string, JobInterviewSummary>> {
    const params: unknown[] = [userId, now];
    const sql = INTERVIEW_SUMMARIES_SQL(scopeCondition(scope, params));
    const rows = await this.dataSource.query<JobInterviewRow[]>(sql, params);
    const summaries = new Map<string, JobInterviewSummary>();
    for (const row of rows) {
      const summary = summaries.get(row.jobApplicationId) ?? {
        next: null,
        last: null,
      };
      if (row.isUpcoming && row.scheduledAt) {
        summary.next = {
          id: row.id,
          stage: row.stage,
          scheduledAt: row.scheduledAt,
          interviewerName: row.interviewerName,
          reminderAt: row.reminderAt,
        };
      } else if (row.happenedAt) {
        summary.last = {
          stage: row.stage,
          at: row.happenedAt,
          outcome: row.outcome,
        };
      }
      summaries.set(row.jobApplicationId, summary);
    }
    return summaries;
  }

  /** Latest in-progress batch v2 tailoring job per job. */
  async findActiveRuns(
    userId: string,
    scope: JobListScope,
  ): Promise<Map<string, JobActiveRunRow>> {
    const params: unknown[] = [
      userId,
      [...ACTIVE_BATCH_RUN_STATUSES],
      [...ACTIVE_BATCH_JOB_STATES],
      ACTIVE_RUN_MAX_AGE_MINUTES,
    ];
    const sql = ACTIVE_RUNS_SQL(scopeCondition(scope, params));
    const rows = await this.dataSource.query<JobActiveRunRow[]>(sql, params);
    return new Map(rows.map((row) => [row.jobApplicationId, row]));
  }

  /** Note count and newest note per job, in one query. */
  async findNoteSummaries(
    userId: string,
    scope: JobListScope,
  ): Promise<Map<string, JobNoteSummary>> {
    const params: unknown[] = [userId, LATEST_NOTE_PREVIEW_LENGTH];
    const sql = NOTE_SUMMARIES_SQL(scopeCondition(scope, params));
    const rows = await this.dataSource.query<JobNoteRow[]>(sql, params);
    return new Map(
      rows.map((row) => [
        row.jobApplicationId,
        {
          count: row.notesCount,
          latest: {
            id: row.id,
            body: row.body,
            isTruncated: row.isTruncated,
            createdAt: row.createdAt,
          },
        },
      ]),
    );
  }

  /**
   * The job a generation belongs to, if the generation is the user's: the
   * linked job, else (older rows) the job whose latest generation it is.
   */
  async findJobIdByGeneration(
    userId: string,
    generationId: string,
  ): Promise<string | null> {
    const generation = await this.generationRepository.findOne({
      where: { id: generationId, user_id: userId },
      select: ['id', 'job_application_id'],
    });
    if (!generation) return null;
    if (generation.job_application_id) {
      const linked = await this.jobRepository.findOne({
        where: { id: generation.job_application_id, user_id: userId },
        select: ['id'],
      });
      if (linked) return linked.id;
    }
    const latestFor = await this.jobRepository.findOne({
      where: { resume_generation_id: generationId, user_id: userId },
      select: ['id'],
      order: { created_at: 'DESC' },
    });
    return latestFor?.id ?? null;
  }
}
