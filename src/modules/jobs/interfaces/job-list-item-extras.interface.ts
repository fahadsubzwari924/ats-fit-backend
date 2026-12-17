import type {
  JobDueInterviewReminder,
  JobNoteSummary,
} from './job-list-item.interface';

/** Per-job data from the extra list queries (absent = none). */
export interface JobListItemExtras {
  notes?: JobNoteSummary;
  dueInterviewReminder?: JobDueInterviewReminder;
}
