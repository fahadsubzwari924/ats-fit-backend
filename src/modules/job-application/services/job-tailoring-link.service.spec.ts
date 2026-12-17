import {
  JobApplication,
  ApplicationStatus,
} from '../../../database/entities/job-application.entity';
import { ResumeGeneration } from '../../../database/entities/resume-generations.entity';
import { NotFoundException } from '../../../shared/exceptions/custom-http-exceptions';
import { JobTailoringLinkService } from './job-tailoring-link.service';
import { TAILORED_HISTORY_NOTE } from '../constants/job-tailoring.constants';

describe('JobTailoringLinkService', () => {
  const userId = 'aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee';
  const otherUserId = 'ffffffff-bbbb-4ccc-8ddd-eeeeeeeeeeee';
  const jobApplicationId = '99999999-2222-4333-8444-555555555555';
  const resumeGenerationId = '11111111-2222-4333-8444-555555555555';

  let savedJob: Partial<JobApplication>;
  let manager: { findOne: jest.Mock; update: jest.Mock };
  let jobApplicationRepository: { findOne: jest.Mock };
  let jobApplicationService: { trackTailoringApplication: jest.Mock };
  let service: JobTailoringLinkService;

  const findOwnedJob = ({
    where,
  }: {
    where: { id: string; user_id: string };
  }): Promise<Partial<JobApplication> | null> =>
    Promise.resolve(
      where.id === savedJob.id && where.user_id === savedJob.user_id
        ? { ...savedJob }
        : null,
    );

  beforeEach(() => {
    savedJob = {
      id: jobApplicationId,
      user_id: userId,
      status: ApplicationStatus.WISHLIST,
      resume_generation_id: null,
      status_history: [
        { from: null, to: ApplicationStatus.WISHLIST, changed_at: 'x' },
      ],
    };
    manager = {
      findOne: jest.fn((_entity: unknown, options: never) =>
        findOwnedJob(options),
      ),
      update: jest.fn(() => Promise.resolve({ affected: 1 })),
    };
    jobApplicationRepository = { findOne: jest.fn(findOwnedJob) };
    jobApplicationService = {
      trackTailoringApplication: jest.fn(() =>
        Promise.resolve({ id: 'new-row' }),
      ),
    };
    const dataSource = {
      transaction: jest.fn((work: (m: typeof manager) => Promise<unknown>) =>
        work(manager),
      ),
    };
    service = new JobTailoringLinkService(
      jobApplicationRepository as never,
      dataSource as never,
      jobApplicationService as never,
    );
  });

  const tailoredInput = {
    userId,
    resumeGenerationId,
    companyName: 'Acme',
    jobPosition: 'Engineer',
    jobDescription: 'x'.repeat(60),
  };

  it('attaches a tailoring to the given job without creating a second row', async () => {
    const job = await service.recordTailoredGeneration({
      ...tailoredInput,
      jobApplicationId,
    });

    expect(
      jobApplicationService.trackTailoringApplication,
    ).not.toHaveBeenCalled();
    expect(manager.update).toHaveBeenCalledWith(
      ResumeGeneration,
      { id: resumeGenerationId, user_id: userId },
      { job_application_id: jobApplicationId },
    );
    expect(manager.update).toHaveBeenCalledWith(
      JobApplication,
      { id: jobApplicationId },
      expect.objectContaining({ resume_generation_id: resumeGenerationId }),
    );
    expect(job?.resume_generation_id).toBe(resumeGenerationId);
    expect(job?.status_history).toHaveLength(2);
    expect(job?.status_history?.[1]).toEqual(
      expect.objectContaining({
        from: ApplicationStatus.WISHLIST,
        to: ApplicationStatus.WISHLIST,
        note: TAILORED_HISTORY_NOTE,
        changed_by_user_id: userId,
      }),
    );
  });

  it('tracks a new job when no job id is given (unchanged behaviour)', async () => {
    const job = await service.recordTailoredGeneration(tailoredInput);

    expect(job).toEqual({ id: 'new-row' });
    expect(
      jobApplicationService.trackTailoringApplication,
    ).toHaveBeenCalledWith(
      expect.objectContaining({
        resumeGenerationId,
        jobApplicationId: undefined,
      }),
    );
    expect(manager.update).not.toHaveBeenCalled();
  });

  it('falls back to tracking a new job when the job was deleted meanwhile', async () => {
    savedJob.id = 'deleted';

    await service.recordTailoredGeneration({
      ...tailoredInput,
      jobApplicationId,
    });

    expect(manager.update).not.toHaveBeenCalled();
    expect(jobApplicationService.trackTailoringApplication).toHaveBeenCalled();
  });

  it("rejects another user's job as not found", async () => {
    await expect(
      service.assertOwnedJob(jobApplicationId, otherUserId),
    ).rejects.toBeInstanceOf(NotFoundException);
  });

  it('returns the job when the caller owns it', async () => {
    await expect(
      service.assertOwnedJob(jobApplicationId, userId),
    ).resolves.toEqual(expect.objectContaining({ id: jobApplicationId }));
  });
});
