import { JobRelevanceVerdict } from '../../job-relevance/enums/job-relevance-verdict.enum';
import { ApplicationStatus } from '../../../database/entities/job-application.entity';
import { JobStage } from '../enums/job-stage.enum';
import { buildJobListItem, toMatchScore } from './job-list-item.builder';
import {
  now,
  day,
  item,
  jobListRow,
} from '../../../test-support/job-list-fixtures';

describe('buildJobListItem', () => {
  it('a job with no generation has latestGeneration null and stage from status', () => {
    const job = item({ status: ApplicationStatus.WISHLIST });
    expect(job.latestGeneration).toBeNull();
    expect(job.stage).toBe(JobStage.SAVED);
    expect(job.fit).toBeNull();
    expect(job.activeRun).toBeNull();
  });

  it('shows no fit when the stored check was unavailable', () => {
    const job = buildJobListItem(
      jobListRow({ fitScore: 0, fitVerdict: JobRelevanceVerdict.UNAVAILABLE }),
      undefined,
      undefined,
      now,
    );
    expect(job.fit).toBeNull();
  });

  it('an accepted offer with a deadline is not "decide offer"', () => {
    const offer = (status: ApplicationStatus) =>
      buildJobListItem(
        jobListRow({ status, decisionDeadline: day(3) }),
        undefined,
        undefined,
        now,
      );
    expect(offer(ApplicationStatus.OFFER_RECEIVED).needsYou).toBe(true);
    expect(offer(ApplicationStatus.ACCEPTED).needsYou).toBe(false);
  });

  it('maps fit, generation with whole-number match scores and interviews', () => {
    const interviewAt = day(1);
    const job = buildJobListItem(
      jobListRow({
        fitScore: 81,
        fitVerdict: JobRelevanceVerdict.HIGH,
        generationId: 'gen-1',
        generationCreatedAt: day(-1),
        generationTemplateId: 'tpl',
        matchScoreBefore: 61.4,
        matchScoreAfter: 87.6,
        hasCoverLetter: true,
      }),
      {
        next: {
          id: 'int-1',
          stage: 'technical' as never,
          scheduledAt: interviewAt,
          interviewerName: 'Sam',
        },
        last: null,
      },
      { jobApplicationId: 'job-1', batchJobId: 'bj-1', state: 'analyzing' },
      now,
    );
    expect(job.fit).toEqual({ score: 81, verdict: JobRelevanceVerdict.HIGH });
    expect(job.latestGeneration).toEqual({
      id: 'gen-1',
      createdAt: day(-1),
      templateId: 'tpl',
      matchScore: { before: 61, after: 88, delta: 27 },
      hasCoverLetter: true,
    });
    expect(job.nextInterview?.scheduledAt).toEqual(interviewAt);
    expect(job.activeRun).toEqual({ batchJobId: 'bj-1', status: 'analyzing' });
    expect(job.nextStep.kind).toBe('view_progress');
    expect(job.nextStepAt).toEqual(interviewAt);
  });

  it('toMatchScore: null without an after score; before/delta null without before', () => {
    expect(toMatchScore(50, null)).toBeNull();
    expect(toMatchScore(null, 70.2)).toEqual({
      before: null,
      after: 70,
      delta: null,
    });
  });
});
