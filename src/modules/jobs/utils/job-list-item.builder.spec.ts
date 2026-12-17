import { JobRelevanceVerdict } from '../../job-relevance/enums/job-relevance-verdict.enum';
import { JobRelevanceEngine } from '../../job-relevance/enums/job-relevance-engine.enum';
import { JobRelevanceDimensionLabel } from '../../job-relevance/enums/job-relevance-dimension-label.enum';
import { ScoreBand } from '../../../shared/enums/score-band.enum';
import { TailoringStage } from '../../resume-tailoring/enums/tailoring-stage.enum';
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
          reminderAt: null,
        },
        last: null,
      },
      {
        jobApplicationId: 'job-1',
        batchJobId: 'bj-1',
        runId: 'run-1',
        state: 'analyzing',
        stage: TailoringStage.REWRITING,
      },
      now,
    );
    expect(job.fit).toEqual({
      score: 81,
      band: ScoreBand.STRONG,
      bandLabel: 'Strong',
      verdict: JobRelevanceVerdict.HIGH,
    });
    expect(job.latestGeneration).toEqual({
      id: 'gen-1',
      createdAt: day(-1),
      templateId: 'tpl',
      matchScore: {
        before: 61,
        after: 88,
        delta: 27,
        band: ScoreBand.STRONG,
        bandLabel: 'Strong',
      },
      hasCoverLetter: true,
      pdfDownloadedAt: null,
      coverLetterGeneratedAt: null,
      coverLetterDownloadedAt: null,
    });
    expect(job.nextInterview?.scheduledAt).toEqual(interviewAt);
    expect(job.activeRun).toEqual({
      batchJobId: 'bj-1',
      runId: 'run-1',
      status: 'analyzing',
      stage: TailoringStage.REWRITING,
      step: 2,
      steps: 4,
    });
    expect(job.nextStep.kind).toBe('view_progress');
    expect(job.nextStepAt).toEqual(interviewAt);
  });

  it('toMatchScore: null without an after score; before/delta null without before', () => {
    expect(toMatchScore(50, null)).toBeNull();
    expect(toMatchScore(null, 70.2)).toEqual({
      before: null,
      after: 70,
      delta: null,
      band: ScoreBand.GOOD,
      bandLabel: 'Good',
    });
  });

  describe('fit band (J7)', () => {
    const fitOf = (overrides: Parameters<typeof item>[0]) =>
      item({ fitVerdict: JobRelevanceVerdict.MEDIUM, ...overrides }).fit;

    it.each([
      [64, ScoreBand.NOT_RECOMMENDED, JobRelevanceVerdict.LOW],
      [65, ScoreBand.GOOD, JobRelevanceVerdict.MEDIUM],
      [79, ScoreBand.GOOD, JobRelevanceVerdict.MEDIUM],
      [80, ScoreBand.STRONG, JobRelevanceVerdict.HIGH],
    ])('score %i → %s, verdict from the band', (score, band, verdict) => {
      expect(fitOf({ fitScore: score })).toMatchObject({ band, verdict });
    });

    it('re-bands fits stored with the old thresholds', () => {
      expect(
        fitOf({ fitScore: 60, fitVerdict: JobRelevanceVerdict.MEDIUM }),
      ).toMatchObject({
        band: ScoreBand.NOT_RECOMMENDED,
        verdict: JobRelevanceVerdict.LOW,
      });
    });

    it('a tech-stack mismatch is Not recommended whatever the score', () => {
      expect(
        fitOf({
          fitScore: 72,
          fitTechStackLabel: JobRelevanceDimensionLabel.MISMATCH,
        })?.band,
      ).toBe(ScoreBand.NOT_RECOMMENDED);
    });

    it('a stored mismatch fit from before the cap shows 64', () => {
      expect(
        fitOf({
          fitScore: 90,
          fitTechStackLabel: JobRelevanceDimensionLabel.MISMATCH,
        }),
      ).toMatchObject({ score: 64, band: ScoreBand.NOT_RECOMMENDED });
    });

    it('a fit whose model failed shows as no fit', () => {
      expect(
        fitOf({ fitScore: 50, fitEngine: JobRelevanceEngine.FALLBACK }),
      ).toBeNull();
    });
  });

  it("puts the next interview's due reminder in nextStep (Home: interview tomorrow)", () => {
    const interviewAt = day(1);
    const reminderAt = day(-0.1);
    const job = buildJobListItem(
      jobListRow(),
      {
        next: {
          id: 'int-1',
          stage: 'technical' as never,
          scheduledAt: interviewAt,
          interviewerName: null,
          reminderAt,
        },
        last: null,
      },
      undefined,
      now,
    );
    expect(job.nextInterview?.reminderAt).toEqual(reminderAt);
    expect(job.needsYou).toBe(true);
    expect(job.nextStep).toEqual({
      kind: 'prepare_interview',
      dueAt: interviewAt,
      interviewId: 'int-1',
      reminderAt,
      reminderDue: true,
    });
  });

  it('a due reminder on a later interview wins over the next one (earliest due)', () => {
    const laterInterviewAt = day(12);
    const reminderAt = day(-0.5);
    const job = buildJobListItem(
      jobListRow(),
      {
        next: {
          id: 'int-next',
          stage: 'technical' as never,
          scheduledAt: day(9),
          interviewerName: null,
          reminderAt: day(8),
        },
        last: null,
      },
      undefined,
      now,
      {
        dueInterviewReminder: {
          interviewId: 'int-later',
          scheduledAt: laterInterviewAt,
          reminderAt,
        },
      },
    );
    expect(job.needsYou).toBe(true);
    expect(job.nextStep).toEqual({
      kind: 'prepare_interview',
      dueAt: laterInterviewAt,
      interviewId: 'int-later',
      reminderAt,
      reminderDue: true,
    });
    expect(job.nextInterview?.id).toBe('int-next');
  });
});
