import type { BatchJobState } from '../../../../database/entities/batch-tailoring-job.entity';

/** A job the stuck-job sweep found, with its run's owner. */
export interface StuckRunJobRow {
  id: string;
  batch_id: string;
  job_index: number;
  job_application_id: string | null;
  state: BatchJobState;
  started_at: Date | null;
  user_id: string;
}
