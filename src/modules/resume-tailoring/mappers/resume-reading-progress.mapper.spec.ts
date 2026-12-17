import { QueueMessage } from '../../../database/entities/queue-message.entity';
import { QueueMessageStatus } from '../../../shared/enums/queue-message.enum';
import {
  ResumeReadingFailureReason,
  ResumeReadingStage,
  ResumeReadingStageStatus,
} from '../enums/resume-reading.enum';
import { advanceReadingTimeline } from '../utils/resume-reading-timeline.util';
import { toResumeReadingProgress } from './resume-reading-progress.mapper';

const at = (seconds: number): Date =>
  new Date(Date.UTC(2026, 0, 1, 0, 0, seconds));

const message = (overrides: Partial<QueueMessage>): QueueMessage =>
  ({
    status: QueueMessageStatus.PROCESSING,
    metadata: {},
    ...overrides,
  }) as QueueMessage;

describe('toResumeReadingProgress', () => {
  const twoSteps = advanceReadingTimeline(
    advanceReadingTimeline({}, ResumeReadingStage.READING_FILE, at(0)),
    ResumeReadingStage.FINDING_ROLES,
    at(2),
  );

  it('shows done, active and pending steps mid-read', () => {
    const progress = toResumeReadingProgress(
      'e1',
      message({
        startedAt: at(0),
        metadata: {
          stage: ResumeReadingStage.FINDING_ROLES,
          stageTimeline: twoSteps,
        },
      }),
    );

    expect(progress.processingStage).toBe(ResumeReadingStage.FINDING_ROLES);
    expect(progress.stages).toEqual([
      {
        name: 'reading_file',
        status: ResumeReadingStageStatus.DONE,
        durationMs: 2000,
      },
      {
        name: 'finding_roles',
        status: ResumeReadingStageStatus.ACTIVE,
        durationMs: null,
      },
      {
        name: 'spotting_lines',
        status: ResumeReadingStageStatus.PENDING,
        durationMs: null,
      },
    ]);
    expect(progress.isFinalFailure).toBe(false);
    expect(progress.totalDurationMs).toBeNull();
  });

  it('reports the total duration once done', () => {
    const done = advanceReadingTimeline(
      advanceReadingTimeline(
        twoSteps,
        ResumeReadingStage.SPOTTING_LINES,
        at(5),
      ),
      ResumeReadingStage.DONE,
      at(9),
    );
    const progress = toResumeReadingProgress(
      'e1',
      message({
        status: QueueMessageStatus.COMPLETED,
        startedAt: at(0),
        completedAt: at(9),
        processingDurationMs: 9000,
        metadata: { stage: ResumeReadingStage.DONE, stageTimeline: done },
      }),
    );

    expect(progress.stages.map((s) => s.durationMs)).toEqual([
      2000, 3000, 4000,
    ]);
    expect(progress.totalDurationMs).toBe(9000);
    expect(progress.completedAt).toEqual(at(9));
  });

  it('shows the failed step and reason only on a final failure', () => {
    const progress = toResumeReadingProgress(
      'e1',
      message({
        status: QueueMessageStatus.FAILED,
        metadata: {
          stage: ResumeReadingStage.READING_FILE,
          stageTimeline: advanceReadingTimeline(
            {},
            ResumeReadingStage.READING_FILE,
            at(0),
          ),
          failureReason: ResumeReadingFailureReason.NO_TEXT,
        },
      }),
    );

    expect(progress.stages[0].status).toBe(ResumeReadingStageStatus.FAILED);
    expect(progress.failureReason).toBe(ResumeReadingFailureReason.NO_TEXT);
    expect(progress.isFinalFailure).toBe(true);
  });

  it('is queued with no stage before the worker starts', () => {
    const progress = toResumeReadingProgress(
      'e1',
      message({ status: QueueMessageStatus.QUEUED }),
    );
    expect(progress.processingStage).toBeNull();
    expect(
      progress.stages.every(
        (s) => s.status === ResumeReadingStageStatus.PENDING,
      ),
    ).toBe(true);
  });
});
