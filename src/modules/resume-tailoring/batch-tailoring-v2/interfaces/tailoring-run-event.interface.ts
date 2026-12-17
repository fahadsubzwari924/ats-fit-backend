import type { TailoringRunEventName } from '../constants/tailoring-runs.constants';

/** One event for the user's runs stream, published in-process. */
export interface TailoringRunEventEnvelope {
  userId: string;
  eventName: TailoringRunEventName;
  data: Record<string, unknown>;
}

/** Which run job an event is about, sent with every job event. */
export interface RunJobRef {
  userId: string;
  runId: string;
  jobId: string;
  jobIndex: number;
  jobApplicationId: string | null;
}
