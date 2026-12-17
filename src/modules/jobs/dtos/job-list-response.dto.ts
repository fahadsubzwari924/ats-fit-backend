import { ApiProperty } from '@nestjs/swagger';
import type {
  JobListItem,
  JobListStats,
} from '../interfaces/job-list-item.interface';

/** Response of `GET /jobs` (camelCase; a new contract for the new UI). */
export class JobListResponseDto {
  @ApiProperty({
    description:
      'Jobs on this page: id, jobPosition, companyName, jobUrl, workMode, location, status, stage, dates, fit, latestGeneration, nextInterview, lastInterview, activeRun, notesCount, latestNote {id, body (first 280 chars), isTruncated, createdAt}, needsYou, nextStep, nextStepAt',
    isArray: true,
    type: Object,
  })
  items: JobListItem[];

  @ApiProperty({ description: 'Jobs matching the filters (all pages)' })
  total: number;

  @ApiProperty({
    description:
      "Counts over all the user's jobs (archived only with include_archived), ignoring the other filters: byStatus, byStage, needsYouCount",
    type: Object,
  })
  stats: JobListStats;
}
