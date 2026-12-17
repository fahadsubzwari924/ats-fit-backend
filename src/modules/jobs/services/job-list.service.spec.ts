import { ApplicationStatus } from '../../../database/entities/job-application.entity';
import { NotFoundException } from '../../../shared/exceptions/custom-http-exceptions';
import { JobListSort } from '../enums/job-list-sort.enum';
import { jobListRow } from '../../../test-support/job-list-fixtures';
import { JobListService } from './job-list.service';
import type { JobListFilters } from '../interfaces/job-list-filters.interface';

describe('JobListService', () => {
  const userId = 'aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee';
  const now = new Date('2026-12-17T12:00:00Z');
  const filters: JobListFilters = {
    includeArchived: false,
    sort: JobListSort.UPDATED_AT,
    limit: 2,
    offset: 0,
  };

  let repository: {
    findJobRows: jest.Mock;
    findInterviewSummaries: jest.Mock;
    findActiveRuns: jest.Mock;
    findNoteSummaries: jest.Mock;
    findJobIdByGeneration: jest.Mock;
  };
  let service: JobListService;
  let reminderRepository: { findDueReminders: jest.Mock };

  beforeEach(() => {
    repository = {
      findJobRows: jest.fn(() =>
        Promise.resolve([
          jobListRow({ id: 'a', updatedAt: new Date('2026-12-10') }),
          jobListRow({
            id: 'b',
            updatedAt: new Date('2026-12-12'),
            status: ApplicationStatus.WISHLIST,
          }),
          jobListRow({ id: 'c', updatedAt: new Date('2026-12-11') }),
        ]),
      ),
      findInterviewSummaries: jest.fn(() => Promise.resolve(new Map())),
      findActiveRuns: jest.fn(() =>
        Promise.resolve(
          new Map([
            [
              'a',
              {
                jobApplicationId: 'a',
                batchJobId: 'bj',
                runId: 'run',
                state: 'queued',
                stage: null,
              },
            ],
          ]),
        ),
      ),
      findNoteSummaries: jest.fn(() =>
        Promise.resolve(
          new Map([
            [
              'b',
              {
                count: 2,
                latest: {
                  id: 'n2',
                  body: 'Call Sam on Monday',
                  isTruncated: false,
                  createdAt: new Date('2026-12-08'),
                },
              },
            ],
          ]),
        ),
      ),
      findJobIdByGeneration: jest.fn(),
    };
    reminderRepository = {
      findDueReminders: jest.fn(() => Promise.resolve(new Map())),
    };
    service = new JobListService(
      repository as never,
      reminderRepository as never,
    );
  });

  it("loads only the signed-in user's jobs, hiding archived by default", async () => {
    await service.listJobs(userId, filters, now);
    const scope = { includeArchived: false };
    expect(repository.findJobRows).toHaveBeenCalledWith(userId, scope);
    expect(repository.findInterviewSummaries).toHaveBeenCalledWith(
      userId,
      scope,
      now,
    );
    expect(repository.findActiveRuns).toHaveBeenCalledWith(userId, scope);
    expect(repository.findNoteSummaries).toHaveBeenCalledWith(userId, scope);
    expect(reminderRepository.findDueReminders).toHaveBeenCalledWith(
      userId,
      scope,
      now,
    );
  });

  it('a due reminder on any upcoming interview makes the job need you', async () => {
    reminderRepository.findDueReminders.mockResolvedValueOnce(
      new Map([
        [
          'c',
          {
            interviewId: 'int-c2',
            scheduledAt: new Date('2027-01-10T10:00:00Z'),
            reminderAt: new Date('2026-12-17T09:00:00Z'),
          },
        ],
      ]),
    );
    const page = await service.listJobs(userId, { ...filters, limit: 3 }, now);
    const job = page.items.find((item) => item.id === 'c');
    expect(job?.needsYou).toBe(true);
    expect(job?.nextStep).toMatchObject({
      kind: 'prepare_interview',
      interviewId: 'int-c2',
      reminderDue: true,
    });
  });

  it('returns notesCount and latestNote per job (0 / null without notes)', async () => {
    const page = await service.listJobs(userId, { ...filters, limit: 3 }, now);
    const byId = new Map(page.items.map((job) => [job.id, job]));
    expect(byId.get('b')).toMatchObject({
      notesCount: 2,
      latestNote: { id: 'n2', body: 'Call Sam on Monday', isTruncated: false },
    });
    expect(byId.get('a')).toMatchObject({ notesCount: 0, latestNote: null });
  });

  it('passes include_archived through to the queries', async () => {
    await service.listJobs(userId, { ...filters, includeArchived: true }, now);
    expect(repository.findJobRows).toHaveBeenCalledWith(userId, {
      includeArchived: true,
    });
  });

  it('pages after filtering and sorting; total and stats cover every page', async () => {
    const page = await service.listJobs(userId, filters, now);
    expect(page.items.map((job) => job.id)).toEqual(['b', 'c']);
    expect(page.total).toBe(3);
    expect(page.stats.needsYouCount).toBe(1);
    expect(page.items[0].nextStep.kind).toBe('tailor');

    const second = await service.listJobs(
      userId,
      { ...filters, offset: 2 },
      now,
    );
    expect(second.items.map((job) => job.id)).toEqual(['a']);
    expect(second.items[0].activeRun).toEqual({
      batchJobId: 'bj',
      runId: 'run',
      status: 'queued',
      stage: null,
      step: 0,
      steps: 4,
    });
  });

  it('stats ignore the filters; total follows them', async () => {
    const page = await service.listJobs(
      userId,
      { ...filters, needsYou: true },
      now,
    );
    expect(page.total).toBe(1);
    expect(page.stats.byStage.applied).toBe(2);
    expect(page.stats.byStage.saved).toBe(1);
  });

  it('skips the other queries when the user has no jobs', async () => {
    repository.findJobRows.mockResolvedValueOnce([]);
    const page = await service.listJobs(userId, filters, now);
    expect(page.items).toEqual([]);
    expect(page.total).toBe(0);
    expect(repository.findInterviewSummaries).not.toHaveBeenCalled();
  });

  describe('getJobByGeneration', () => {
    it('returns the job, archived ones included', async () => {
      repository.findJobIdByGeneration.mockResolvedValue('b');
      repository.findJobRows.mockResolvedValueOnce([jobListRow({ id: 'b' })]);
      const job = await service.getJobByGeneration(userId, 'gen', now);
      expect(job.id).toBe('b');
      expect(repository.findJobIdByGeneration).toHaveBeenCalledWith(
        userId,
        'gen',
      );
      expect(repository.findJobRows).toHaveBeenCalledWith(userId, {
        includeArchived: true,
        jobId: 'b',
      });
    });

    it("404s for another user's generation", async () => {
      repository.findJobIdByGeneration.mockResolvedValue(null);
      await expect(
        service.getJobByGeneration(userId, 'gen', now),
      ).rejects.toBeInstanceOf(NotFoundException);
      expect(repository.findJobRows).not.toHaveBeenCalled();
    });
  });
});
