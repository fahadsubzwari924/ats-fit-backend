import { ApplicationStatus } from '../../../database/entities/job-application.entity';
import { JobStage } from '../enums/job-stage.enum';
import { computeJobListStats, filterJobListItems } from './job-list.filter';
import {
  day,
  item,
  ids,
  filters,
} from '../../../test-support/job-list-fixtures';

describe('filterJobListItems', () => {
  const jobs = [
    item({ id: 'a', jobPosition: 'Senior React Dev', companyName: 'Zeta' }),
    item({
      id: 'b',
      companyName: 'Reactive Labs',
      status: ApplicationStatus.WISHLIST,
      generationId: 'g',
      generationCreatedAt: day(-1),
    }),
    item({ id: 'c', status: ApplicationStatus.SCREENING }),
    item({ id: 'd', status: ApplicationStatus.REJECTED }),
  ];

  it('q searches position and company, case-insensitively', () => {
    expect(ids(filterJobListItems(jobs, filters({ q: '  REACT ' })))).toEqual([
      'a',
      'b',
    ]);
  });

  it('status accepts several statuses', () => {
    const statuses = [ApplicationStatus.SCREENING, ApplicationStatus.REJECTED];
    expect(ids(filterJobListItems(jobs, filters({ statuses })))).toEqual([
      'c',
      'd',
    ]);
  });

  it('stage accepts several stages', () => {
    const stages = [JobStage.SAVED, JobStage.INTERVIEWING];
    expect(ids(filterJobListItems(jobs, filters({ stages })))).toEqual([
      'b',
      'c',
    ]);
  });

  it('tailored filters on having a generation', () => {
    expect(ids(filterJobListItems(jobs, filters({ tailored: true })))).toEqual([
      'b',
    ]);
    expect(ids(filterJobListItems(jobs, filters({ tailored: false })))).toEqual(
      ['a', 'c', 'd'],
    );
  });

  it('needs_you filters on the rules', () => {
    expect(ids(filterJobListItems(jobs, filters({ needsYou: true })))).toEqual([
      'b',
    ]);
  });

  it('stats count every status and stage, zero-filled', () => {
    const stats = computeJobListStats(jobs);
    expect(stats.needsYouCount).toBe(1);
    expect(stats.byStage).toEqual({
      saved: 1,
      applied: 1,
      interviewing: 1,
      offer: 0,
      closed: 1,
    });
    expect(stats.byStatus.applied).toBe(1);
    expect(stats.byStatus.accepted).toBe(0);
    expect(Object.keys(stats.byStatus)).toHaveLength(11);
  });
});
