import { JobStage } from '../enums/job-stage.enum';
import { JobListSort, JobListSortOrder } from '../enums/job-list-sort.enum';
import type { JobListItem } from '../interfaces/job-list-item.interface';

const SORT_VALUE: Record<JobListSort, (item: JobListItem) => number | null> = {
  [JobListSort.NEXT_STEP]: (item) => item.nextStepAt?.getTime() ?? null,
  [JobListSort.UPDATED_AT]: (item) => item.updatedAt.getTime(),
  [JobListSort.CREATED_AT]: (item) => item.createdAt.getTime(),
  [JobListSort.FIT]: (item) => item.fit?.score ?? null,
  [JobListSort.MATCH]: (item) =>
    item.latestGeneration?.matchScore?.after ?? null,
};

export const DEFAULT_ORDER_BY_SORT: Record<JobListSort, JobListSortOrder> = {
  [JobListSort.NEXT_STEP]: JobListSortOrder.ASC,
  [JobListSort.UPDATED_AT]: JobListSortOrder.DESC,
  [JobListSort.CREATED_AT]: JobListSortOrder.DESC,
  [JobListSort.FIT]: JobListSortOrder.DESC,
  [JobListSort.MATCH]: JobListSortOrder.DESC,
};

function compareNullsLast(
  left: number | null,
  right: number | null,
  direction: number,
): number {
  if (left === right) return 0;
  if (left === null) return 1;
  if (right === null) return -1;
  return (left - right) * direction;
}

/** Most recently updated first, then id, so pages never shuffle. */
function compareTieBreak(left: JobListItem, right: JobListItem): number {
  const byUpdated = right.updatedAt.getTime() - left.updatedAt.getTime();
  if (byUpdated !== 0) return byUpdated;
  return left.id < right.id ? -1 : left.id > right.id ? 1 : 0;
}

/**
 * Sorts a copy of the list. Missing values always go last whatever the
 * order; for `next_step`, Closed jobs also always go last.
 */
export function sortJobListItems(
  items: JobListItem[],
  sort: JobListSort,
  order: JobListSortOrder = DEFAULT_ORDER_BY_SORT[sort],
): JobListItem[] {
  const valueOf = SORT_VALUE[sort];
  const direction = order === JobListSortOrder.ASC ? 1 : -1;
  return [...items].sort((left, right) => {
    if (sort === JobListSort.NEXT_STEP) {
      const leftClosed = left.stage === JobStage.CLOSED ? 1 : 0;
      const rightClosed = right.stage === JobStage.CLOSED ? 1 : 0;
      if (leftClosed !== rightClosed) return leftClosed - rightClosed;
    }
    const byValue = compareNullsLast(valueOf(left), valueOf(right), direction);
    return byValue !== 0 ? byValue : compareTieBreak(left, right);
  });
}
