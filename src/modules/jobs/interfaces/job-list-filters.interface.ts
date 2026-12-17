import type { ApplicationStatus } from '../../../database/entities/job-application.entity';
import type { JobStage } from '../enums/job-stage.enum';
import type {
  JobListSort,
  JobListSortOrder,
} from '../enums/job-list-sort.enum';

/** Validated `GET /jobs` query, as the service receives it. */
export interface JobListFilters {
  q?: string;
  statuses?: ApplicationStatus[];
  stages?: JobStage[];
  tailored?: boolean;
  needsYou?: boolean;
  includeArchived: boolean;
  sort: JobListSort;
  order?: JobListSortOrder;
  limit: number;
  offset: number;
}

/** Which of the user's jobs to load: archived or not, or one job by id. */
export interface JobListScope {
  includeArchived: boolean;
  jobId?: string;
}
