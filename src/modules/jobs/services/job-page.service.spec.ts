import {
  ApplicationSource,
  ApplicationStatus,
  JobApplication,
} from '../../../database/entities/job-application.entity';
import { UserType } from '../../../database/entities/user.entity';
import { JobRelevanceVerdict } from '../../job-relevance/enums/job-relevance-verdict.enum';
import { JobRelevanceSkipReason } from '../../job-relevance/enums/job-relevance-skip-reason.enum';
import {
  BadRequestException,
  NotFoundException,
} from '../../../shared/exceptions/custom-http-exceptions';
import { ERROR_CODES } from '../../../shared/constants/error-codes';
import type { UserContext } from '../../resume-tailoring/interfaces/user-context.interface';
import { FitUnavailableReason } from '../enums/fit-unavailable-reason.enum';
import { JobFitService } from './job-fit.service';
import { JobPageService } from './job-page.service';
import { JobDetailsFillService } from './job-details-fill.service';

describe('JobPageService', () => {
  const userContext: UserContext = {
    userId: 'aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee',
    userType: UserType.REGISTERED,
    plan: 'freemium',
  };
  const jobId = '99999999-2222-4333-8444-555555555555';
  const scoredFit = {
    score: 82,
    verdict: JobRelevanceVerdict.HIGH,
    fitCheckUsed: true,
    fitChecksRemaining: 9,
  };

  let jobApplicationService: { createJobApplication: jest.Mock };
  let jobTailoringLink: { assertOwnedJob: jest.Mock };
  let orchestrator: { checkRelevanceOnly: jest.Mock };
  let jobRepository: { update: jest.Mock };
  let service: JobPageService;

  beforeEach(() => {
    jobApplicationService = {
      createJobApplication: jest.fn((row: Partial<JobApplication>) =>
        Promise.resolve({ id: jobId, ...row }),
      ),
    };
    jobTailoringLink = { assertOwnedJob: jest.fn() };
    orchestrator = {
      checkRelevanceOnly: jest.fn(() => Promise.resolve({ ...scoredFit })),
    };
    jobRepository = { update: jest.fn(() => Promise.resolve({ affected: 1 })) };
    const jobFitService = new JobFitService(
      jobRepository as never,
      orchestrator as never,
    );
    service = new JobPageService(
      jobApplicationService as never,
      jobTailoringLink as never,
      jobFitService,
      new JobDetailsFillService(jobRepository as never),
    );
  });

  const createInput = {
    userContext,
    jobDescription: 'x'.repeat(80),
    jobPosition: 'Engineer',
    companyName: 'Acme',
    jobUrl: 'https://jobs.example.com/1',
  };

  it('saves the job as wishlist, then saves its fit', async () => {
    const created = await service.createJob(createInput);

    expect(jobApplicationService.createJobApplication).toHaveBeenCalledWith(
      expect.objectContaining({
        user_id: userContext.userId,
        status: ApplicationStatus.WISHLIST,
        application_source: ApplicationSource.JOB_PAGE,
        job_url: createInput.jobUrl,
      }),
    );
    expect(jobRepository.update).toHaveBeenCalledWith(
      { id: jobId },
      {
        fit_result: { score: 82, verdict: JobRelevanceVerdict.HIGH },
        fit_checked_at: expect.any(Date) as Date,
      },
    );
    expect(created.fit).toEqual({
      score: 82,
      verdict: JobRelevanceVerdict.HIGH,
    });
    expect(created.fitCheckUsed).toBe(true);
    expect(created.fitChecksRemaining).toBe(9);
    expect(created.fitUnavailableReason).toBeUndefined();
    expect(created.job.fit_result).toEqual(created.fit);
  });

  it('still saves the job when the fit-check limit is reached', async () => {
    orchestrator.checkRelevanceOnly.mockResolvedValueOnce({
      verdict: JobRelevanceVerdict.UNAVAILABLE,
      unavailableReason: JobRelevanceSkipReason.QUOTA_EXHAUSTED,
      fitCheckUsed: false,
      fitChecksRemaining: 0,
    });

    const created = await service.createJob(createInput);

    expect(created.job.id).toBe(jobId);
    expect(created.fit).toBeNull();
    expect(created.fitUnavailableReason).toBe(
      FitUnavailableReason.LIMIT_REACHED,
    );
    expect(created.fitChecksRemaining).toBe(0);
    expect(jobRepository.update).not.toHaveBeenCalled();
  });

  it('reports no_resume when the user has no resume to check against', async () => {
    orchestrator.checkRelevanceOnly.mockResolvedValueOnce({
      verdict: JobRelevanceVerdict.UNAVAILABLE,
      unavailableReason: JobRelevanceSkipReason.NO_PROFILE,
    });

    const created = await service.createJob(createInput);

    expect(created.fitUnavailableReason).toBe(FitUnavailableReason.NO_RESUME);
  });

  it('still saves the job when the fit check throws', async () => {
    orchestrator.checkRelevanceOnly.mockRejectedValueOnce(new Error('boom'));

    const created = await service.createJob(createInput);

    expect(created.job.id).toBe(jobId);
    expect(created.fit).toBeNull();
    expect(created.fitUnavailableReason).toBe(FitUnavailableReason.FAILED);
    expect(created.fitChecksRemaining).toBeNull();
  });

  it('re-checks the fit of an owned job with a description', async () => {
    jobTailoringLink.assertOwnedJob.mockResolvedValueOnce({
      id: jobId,
      job_description: 'x'.repeat(80),
    });

    const rechecked = await service.recheckFit(jobId, userContext);

    expect(jobTailoringLink.assertOwnedJob).toHaveBeenCalledWith(
      jobId,
      userContext.userId,
    );
    expect(rechecked.fit).toEqual({
      score: 82,
      verdict: JobRelevanceVerdict.HIGH,
    });
  });

  it("returns 404 for another user's job", async () => {
    jobTailoringLink.assertOwnedJob.mockRejectedValueOnce(
      new NotFoundException('Job not found'),
    );

    await expect(service.recheckFit(jobId, userContext)).rejects.toBeInstanceOf(
      NotFoundException,
    );
    expect(orchestrator.checkRelevanceOnly).not.toHaveBeenCalled();
  });

  it('returns 400 for a tracked-only job with no description', async () => {
    jobTailoringLink.assertOwnedJob.mockResolvedValueOnce({
      id: jobId,
      job_description: null,
    });

    const recheck = service.recheckFit(jobId, userContext);

    await expect(recheck).rejects.toBeInstanceOf(BadRequestException);
    await expect(recheck).rejects.toMatchObject({
      response: { errorCode: ERROR_CODES.JOB_DESCRIPTION_REQUIRED },
    });
  });

  describe('position and company from the job description', () => {
    const readFit = {
      ...scoredFit,
      jobPosition: 'Senior Backend Engineer',
      companyName: 'Globex',
    };
    const blankInput = {
      userContext,
      jobDescription: 'x'.repeat(80),
      jobUrl: 'https://jobs.example.com/1',
    };

    it('keeps values the user typed and never overwrites them', async () => {
      orchestrator.checkRelevanceOnly.mockResolvedValueOnce({ ...readFit });

      const created = await service.createJob(createInput);

      expect(created.job.job_position).toBe('Engineer');
      expect(created.job.company_name).toBe('Acme');
      expect(created.detailsFromDescription).toEqual({
        jobPosition: false,
        companyName: false,
      });
      expect(created.detailsNeeded).toBe(false);
      expect(jobRepository.update).toHaveBeenCalledTimes(1);
    });

    it('saves empty fields as blank, then fills them from the fit', async () => {
      orchestrator.checkRelevanceOnly.mockResolvedValueOnce({ ...readFit });

      const created = await service.createJob(blankInput);

      expect(jobApplicationService.createJobApplication).toHaveBeenCalledWith(
        expect.objectContaining({ job_position: '', company_name: '' }),
      );
      expect(orchestrator.checkRelevanceOnly).toHaveBeenCalledWith(
        expect.objectContaining({ jobPosition: '', companyName: '' }),
      );
      expect(jobRepository.update).toHaveBeenCalledWith(
        { id: jobId },
        { job_position: 'Senior Backend Engineer', company_name: 'Globex' },
      );
      expect(created.job.job_position).toBe('Senior Backend Engineer');
      expect(created.job.company_name).toBe('Globex');
      expect(created.detailsFromDescription).toEqual({
        jobPosition: true,
        companyName: true,
      });
      expect(created.detailsNeeded).toBe(false);
    });

    it('fills only the empty field when the user typed the other', async () => {
      orchestrator.checkRelevanceOnly.mockResolvedValueOnce({ ...readFit });

      const created = await service.createJob({
        ...blankInput,
        companyName: 'Initech',
      });

      expect(jobRepository.update).toHaveBeenCalledWith(
        { id: jobId },
        { job_position: 'Senior Backend Engineer' },
      );
      expect(created.job.company_name).toBe('Initech');
      expect(created.detailsFromDescription).toEqual({
        jobPosition: true,
        companyName: false,
      });
    });

    it('asks the user when the description does not name the company', async () => {
      orchestrator.checkRelevanceOnly.mockResolvedValueOnce({
        ...readFit,
        companyName: '',
      });

      const created = await service.createJob(blankInput);

      expect(created.job.company_name).toBe('');
      expect(created.detailsFromDescription.companyName).toBe(false);
      expect(created.detailsNeeded).toBe(true);
    });

    it('asks the user when the fit check could not run', async () => {
      orchestrator.checkRelevanceOnly.mockResolvedValueOnce({
        verdict: JobRelevanceVerdict.UNAVAILABLE,
        unavailableReason: JobRelevanceSkipReason.QUOTA_EXHAUSTED,
        fitCheckUsed: false,
        fitChecksRemaining: 0,
      });

      const created = await service.createJob(blankInput);

      expect(created.fit).toBeNull();
      expect(created.detailsFromDescription).toEqual({
        jobPosition: false,
        companyName: false,
      });
      expect(created.detailsNeeded).toBe(true);
      expect(jobRepository.update).not.toHaveBeenCalled();
    });

    it('asks the user when the fit check throws', async () => {
      orchestrator.checkRelevanceOnly.mockRejectedValueOnce(new Error('boom'));

      const created = await service.createJob(blankInput);

      expect(created.detailsNeeded).toBe(true);
    });

    it('asks the user when saving the filled fields fails', async () => {
      orchestrator.checkRelevanceOnly.mockResolvedValueOnce({ ...readFit });
      jobRepository.update
        .mockResolvedValueOnce({ affected: 1 })
        .mockRejectedValueOnce(new Error('db down'));

      const created = await service.createJob(blankInput);

      expect(created.job.job_position).toBe('');
      expect(created.detailsFromDescription.jobPosition).toBe(false);
      expect(created.detailsNeeded).toBe(true);
    });

    it('re-check fills fields that are still empty', async () => {
      jobTailoringLink.assertOwnedJob.mockResolvedValueOnce({
        id: jobId,
        job_description: 'x'.repeat(80),
        job_position: '',
        company_name: 'Acme',
      });
      orchestrator.checkRelevanceOnly.mockResolvedValueOnce({ ...readFit });

      const rechecked = await service.recheckFit(jobId, userContext);

      expect(jobRepository.update).toHaveBeenCalledWith(
        { id: jobId },
        { job_position: 'Senior Backend Engineer' },
      );
      expect(rechecked.job.company_name).toBe('Acme');
      expect(rechecked.detailsFromDescription).toEqual({
        jobPosition: true,
        companyName: false,
      });
      expect(rechecked.detailsNeeded).toBe(false);
    });
  });
});
