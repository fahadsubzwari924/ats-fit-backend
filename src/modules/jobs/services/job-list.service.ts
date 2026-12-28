import { Injectable } from '@nestjs/common';
import { NotFoundException } from '../../../shared/exceptions/custom-http-exceptions';
import { ERROR_CODES } from '../../../shared/constants/error-codes';
import { JobListRepository } from '../repositories/job-list.repository';
import { JobInterviewReminderRepository } from '../repositories/job-interview-reminder.repository';
import { buildJobListItem } from '../utils/job-list-item.builder';
import {
  computeJobListStats,
  filterJobListItems,
} from '../utils/job-list.filter';
import { sortJobListItems } from '../utils/job-list.sorter';
import type {
  JobListFilters,
  JobListScope,
} from '../interfaces/job-list-filters.interface';
import type {
  JobListItem,
  JobListPage,
} from '../interfaces/job-list-item.interface';

export const JOB_NOT_FOUND_MESSAGE = 'Job not found';

/**
 * The one jobs list (Home, Jobs page, tracker, sidebar count, ⌘K).
 *
 * Needs-you and next-step rules depend on interviews, runs and dates, so they
 * are computed in memory over a light projection of all the user's jobs (a
 * few hundred rows at most), which keeps filtering, `sort=next_step`, totals
 * and stats correct across pages. Five queries per request, no N+1.
 */
@Injectable()
export class JobListService {
  constructor(
    private readonly jobListRepository: JobListRepository,
    private readonly reminderRepository: JobInterviewReminderRepository,
  ) {}

  async listJobs(
    userId: string,
    filters: JobListFilters,
    now: Date = new Date(),
  ): Promise<JobListPage> {
    const allJobs = await this.loadItems(
      userId,
      { includeArchived: filters.includeArchived },
      now,
    );
    const matching = sortJobListItems(
      filterJobListItems(allJobs, filters),
      filters.sort,
      filters.order,
    );
    return {
      items: matching.slice(filters.offset, filters.offset + filters.limit),
      total: matching.length,
      stats: computeJobListStats(allJobs),
    };
  }

  /** One of the user's jobs, archived ones included (the job page). */
  async getJob(
    userId: string,
    jobId: string,
    now: Date = new Date(),
  ): Promise<JobListItem> {
    const [job] = await this.loadItems(
      userId,
      { includeArchived: true, jobId },
      now,
    );
    if (!job) {
      throw new NotFoundException(JOB_NOT_FOUND_MESSAGE, ERROR_CODES.NOT_FOUND);
    }
    return job;
  }

  /** The user's job a generation was made for (letter and result screens). */
  async getJobByGeneration(
    userId: string,
    generationId: string,
    now: Date = new Date(),
  ): Promise<JobListItem> {
    const jobId = await this.jobListRepository.findJobIdByGeneration(
      userId,
      generationId,
    );
    const [job] = jobId
      ? await this.loadItems(userId, { includeArchived: true, jobId }, now)
      : [];
    if (!job) {
      throw new NotFoundException(JOB_NOT_FOUND_MESSAGE, ERROR_CODES.NOT_FOUND);
    }
    return job;
  }

  private async loadItems(
    userId: string,
    scope: JobListScope,
    now: Date,
  ): Promise<JobListItem[]> {
    const rows = await this.jobListRepository.findJobRows(userId, scope);
    if (!rows.length) return [];
    const [interviews, activeRuns, notes, dueReminders] = await Promise.all([
      this.jobListRepository.findInterviewSummaries(userId, scope, now),
      this.jobListRepository.findActiveRuns(userId, scope),
      this.jobListRepository.findNoteSummaries(userId, scope),
      this.reminderRepository.findDueReminders(userId, scope, now),
    ]);
    return rows.map((row) =>
      buildJobListItem(
        row,
        interviews.get(row.id),
        activeRuns.get(row.id),
        now,
        {
          notes: notes.get(row.id),
          dueInterviewReminder: dueReminders.get(row.id),
        },
      ),
    );
  }
}
