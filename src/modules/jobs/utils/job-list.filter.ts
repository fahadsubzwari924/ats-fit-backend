import { ApplicationStatus } from '../../../database/entities/job-application.entity';
import { JobStage } from '../enums/job-stage.enum';
import type { JobListFilters } from '../interfaces/job-list-filters.interface';
import type {
  JobListItem,
  JobListStats,
} from '../interfaces/job-list-item.interface';

function matchesSearch(item: JobListItem, search: string): boolean {
  return (
    item.jobPosition.toLowerCase().includes(search) ||
    item.companyName.toLowerCase().includes(search)
  );
}

/** Applies q, status, stage, tailored and needs_you (archive is done in SQL). */
export function filterJobListItems(
  items: JobListItem[],
  filters: JobListFilters,
): JobListItem[] {
  const search = filters.q?.trim().toLowerCase();
  const statuses = filters.statuses?.length ? new Set(filters.statuses) : null;
  const stages = filters.stages?.length ? new Set(filters.stages) : null;
  return items.filter(
    (item) =>
      (!search || matchesSearch(item, search)) &&
      (!statuses || statuses.has(item.status)) &&
      (!stages || stages.has(item.stage)) &&
      (filters.tailored === undefined ||
        (item.latestGeneration !== null) === filters.tailored) &&
      (filters.needsYou === undefined || item.needsYou === filters.needsYou),
  );
}

function zeroCounts<Key extends string>(keys: Key[]): Record<Key, number> {
  return Object.fromEntries(keys.map((key) => [key, 0])) as Record<Key, number>;
}

/** Counts for tabs and the sidebar: every status and stage is present. */
export function computeJobListStats(items: JobListItem[]): JobListStats {
  const byStatus = zeroCounts(Object.values(ApplicationStatus));
  const byStage = zeroCounts(Object.values(JobStage));
  let needsYouCount = 0;
  for (const item of items) {
    byStatus[item.status] += 1;
    byStage[item.stage] += 1;
    if (item.needsYou) needsYouCount += 1;
  }
  return { byStatus, byStage, needsYouCount };
}
