import { Repository } from 'typeorm';
import { JobApplication } from '../../../database/entities/job-application.entity';
import { JobApplicationArchiveService } from './job-application-archive.service';

describe('JobApplicationArchiveService', () => {
  const userId = 'user-1';
  const jobId = 'job-1';
  let row: Partial<JobApplication>;
  let repository: {
    findOne: jest.Mock;
    update: jest.Mock;
  };
  let service: JobApplicationArchiveService;

  beforeEach(() => {
    row = { id: jobId, user_id: userId, archived_at: null };
    repository = {
      findOne: jest.fn(({ where }: { where: { user_id: string } }) =>
        Promise.resolve(where.user_id === userId ? { ...row } : null),
      ),
      update: jest.fn(() => Promise.resolve({ affected: 1 })),
    };
    service = new JobApplicationArchiveService(
      repository as unknown as Repository<JobApplication>,
    );
  });

  it('archives with the current time and is idempotent', async () => {
    const now = new Date('2026-12-17T10:00:00.000Z');
    const archived = await service.archive(jobId, userId, now);
    expect(archived.archived_at).toEqual(now);
    expect(repository.update).toHaveBeenCalledWith(
      { id: jobId },
      { archived_at: now },
    );

    row.archived_at = now;
    repository.update.mockClear();
    const again = await service.archive(jobId, userId, new Date());
    expect(again.archived_at).toEqual(now);
    expect(repository.update).not.toHaveBeenCalled();
  });

  it('unarchives', async () => {
    row.archived_at = new Date();
    const job = await service.unarchive(jobId, userId);
    expect(job.archived_at).toBeNull();
    expect(repository.update).toHaveBeenCalledWith(
      { id: jobId },
      { archived_at: null },
    );
  });

  it("another user's job is 404", async () => {
    await expect(service.archive(jobId, 'other')).rejects.toMatchObject({
      status: 404,
    });
  });
});
