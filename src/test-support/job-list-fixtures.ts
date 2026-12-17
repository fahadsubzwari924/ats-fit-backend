import { ApplicationStatus } from '../database/entities/job-application.entity';
import { JobListSort } from '../modules/jobs/enums/job-list-sort.enum';
import { buildJobListItem } from '../modules/jobs/utils/job-list-item.builder';
import type { JobListRow } from '../modules/jobs/interfaces/job-list-source-rows.interface';
import type { JobListFilters } from '../modules/jobs/interfaces/job-list-filters.interface';
import type { JobListItem } from '../modules/jobs/interfaces/job-list-item.interface';

/** Test fixture: a light job row with sensible defaults. */
export function jobListRow(overrides: Partial<JobListRow> = {}): JobListRow {
  return {
    id: 'job-1',
    jobPosition: 'Backend Engineer',
    companyName: 'Acme',
    jobUrl: null,
    workMode: null,
    location: null,
    status: ApplicationStatus.APPLIED,
    createdAt: new Date('2026-12-01T00:00:00Z'),
    updatedAt: new Date('2026-12-01T00:00:00Z'),
    appliedAt: null,
    followUpDate: null,
    decisionDeadline: null,
    applicationDeadline: null,
    archivedAt: null,
    fitScore: null,
    fitVerdict: null,
    fitEngine: null,
    fitTechStackLabel: null,
    generationId: null,
    generationCreatedAt: null,
    generationTemplateId: null,
    matchScoreBefore: null,
    matchScoreAfter: null,
    hasCoverLetter: null,
    pdfDownloadedAt: null,
    coverLetterGeneratedAt: null,
    coverLetterDownloadedAt: null,
    ...overrides,
  };
}

export const now = new Date('2026-12-17T12:00:00Z');
export const day = (offset: number): Date =>
  new Date(now.getTime() + offset * 24 * 3600 * 1000);
/** A built list item from a fixture row (no interviews, no run). */
export const item = (overrides: Partial<JobListRow>): JobListItem =>
  buildJobListItem(jobListRow(overrides), undefined, undefined, now);
export const ids = (items: JobListItem[]): string[] =>
  items.map((job) => job.id);
export const filters = (
  overrides: Partial<JobListFilters>,
): JobListFilters => ({
  includeArchived: false,
  sort: JobListSort.NEXT_STEP,
  limit: 50,
  offset: 0,
  ...overrides,
});
