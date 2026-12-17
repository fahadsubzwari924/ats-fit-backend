import { ApplicationStatus } from '../../../database/entities/job-application.entity';
import { JobRelevanceVerdict } from '../../job-relevance/enums/job-relevance-verdict.enum';
import { JobListSort, JobListSortOrder } from '../enums/job-list-sort.enum';
import { sortJobListItems } from './job-list.sorter';
import { day, item, ids } from '../../../test-support/job-list-fixtures';

describe('sortJobListItems', () => {
  const jobs = [
    item({ id: 'none', updatedAt: day(-3), createdAt: day(-9) }),
    item({
      id: 'later',
      followUpDate: day(5),
      updatedAt: day(-1),
      fitScore: 40,
      fitVerdict: JobRelevanceVerdict.LOW,
      createdAt: day(-5),
    }),
    item({
      id: 'closed',
      status: ApplicationStatus.REJECTED,
      followUpDate: day(-9),
      updatedAt: day(0),
      createdAt: day(-1),
    }),
    item({
      id: 'soon',
      decisionDeadline: day(1),
      updatedAt: day(-2),
      fitScore: 90,
      fitVerdict: JobRelevanceVerdict.HIGH,
      generationId: 'g1',
      generationCreatedAt: day(-2),
      matchScoreAfter: 70,
      createdAt: day(-7),
    }),
    item({
      id: 'match',
      generationId: 'g2',
      generationCreatedAt: day(-2),
      matchScoreAfter: 85,
      updatedAt: day(-4),
      createdAt: day(-3),
    }),
  ];

  it('next_step: nextStepAt ascending, nulls last, closed always last', () => {
    expect(ids(sortJobListItems(jobs, JobListSort.NEXT_STEP))).toEqual([
      'soon',
      'later',
      'none',
      'match',
      'closed',
    ]);
    expect(
      ids(sortJobListItems(jobs, JobListSort.NEXT_STEP, JobListSortOrder.DESC)),
    ).toEqual(['later', 'soon', 'none', 'match', 'closed']);
  });

  it('updated_at and created_at default to newest first', () => {
    expect(ids(sortJobListItems(jobs, JobListSort.UPDATED_AT))).toEqual([
      'closed',
      'later',
      'soon',
      'none',
      'match',
    ]);
    expect(
      ids(sortJobListItems(jobs, JobListSort.CREATED_AT, JobListSortOrder.ASC)),
    ).toEqual(['none', 'soon', 'later', 'match', 'closed']);
  });

  it('fit sorts by fit score, missing last', () => {
    expect(ids(sortJobListItems(jobs, JobListSort.FIT))).toEqual([
      'soon',
      'later',
      'closed',
      'none',
      'match',
    ]);
  });

  it('match sorts by the latest generation after score, missing last', () => {
    expect(ids(sortJobListItems(jobs, JobListSort.MATCH)).slice(0, 2)).toEqual([
      'match',
      'soon',
    ]);
    expect(
      ids(
        sortJobListItems(jobs, JobListSort.MATCH, JobListSortOrder.ASC),
      ).slice(0, 2),
    ).toEqual(['soon', 'match']);
  });
});
