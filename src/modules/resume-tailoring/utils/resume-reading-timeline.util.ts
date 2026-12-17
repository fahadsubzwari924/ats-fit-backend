import { ResumeReadingStage } from '../enums/resume-reading.enum';
import { ResumeReadingTimeline } from '../interfaces/resume-reading.interface';

/**
 * Closes every open step and opens `stage` (unless it is `done`).
 * Returns a new timeline; the input is not changed.
 */
export function advanceReadingTimeline(
  timeline: ResumeReadingTimeline,
  stage: ResumeReadingStage,
  at: Date,
): ResumeReadingTimeline {
  const iso = at.toISOString();
  const next: ResumeReadingTimeline = {};
  for (const [name, times] of Object.entries(timeline)) {
    next[name as ResumeReadingStage] = {
      ...times,
      completedAt: times.completedAt ?? iso,
    };
  }
  if (stage !== ResumeReadingStage.DONE) next[stage] = { startedAt: iso };
  return next;
}
