/** Row returned when a run moves to its final status. */
export interface FinishedRunRow {
  total_jobs: number;
  completed_jobs: number;
  failed_jobs: number;
  status: string;
  user_id: string;
  completed_at: Date;
  duration_ms: string | number | null;
}

export interface RunCounterDelta {
  completed?: number;
  failed?: number;
}
