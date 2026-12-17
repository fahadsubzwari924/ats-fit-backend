import { Injectable } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import { DUE_INTERVIEW_REMINDERS_SQL, scopeCondition } from './job-list.sql';
import type { JobListScope } from '../interfaces/job-list-filters.interface';
import type { JobDueReminderRow } from '../interfaces/job-list-source-rows.interface';
import type { JobDueInterviewReminder } from '../interfaces/job-list-item.interface';

/** Due interview reminders behind "Needs you" in `GET /jobs`. */
@Injectable()
export class JobInterviewReminderRepository {
  constructor(@InjectDataSource() private readonly dataSource: DataSource) {}

  /** The earliest due reminder per job, over all its upcoming interviews. */
  async findDueReminders(
    userId: string,
    scope: JobListScope,
    now: Date,
  ): Promise<Map<string, JobDueInterviewReminder>> {
    const params: unknown[] = [userId, now];
    const sql = DUE_INTERVIEW_REMINDERS_SQL(scopeCondition(scope, params));
    const rows = await this.dataSource.query<JobDueReminderRow[]>(sql, params);
    return new Map(
      rows.map((row) => [
        row.jobApplicationId,
        {
          interviewId: row.interviewId,
          scheduledAt: row.scheduledAt,
          reminderAt: row.reminderAt,
        },
      ]),
    );
  }
}
