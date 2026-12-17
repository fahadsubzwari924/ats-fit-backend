import { TailoringRunsService } from './tailoring-runs.service';
import { TailoringRunQuotaService } from './tailoring-run-quota.service';
import { TailoringRunJobsResolver } from './tailoring-run-jobs.resolver';
import { TAILORING_RUN_SSE_EVENTS } from './constants/tailoring-runs.constants';
import { ERROR_CODES } from '../../../shared/constants/error-codes';
import { FeatureType } from '../../../database/entities/usage-tracking.entity';
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  NotFoundException,
} from '../../../shared/exceptions/custom-http-exceptions';
import type { UserContext as AuthUserContext } from '../../auth/types/user-context.type';

const freeUser = {
  userId: 'user-a',
  userType: 'registered',
  plan: 'freemium',
  isPremium: false,
  ipAddress: '127.0.0.1',
  userAgent: 'jest',
} as AuthUserContext;
const proUser = { ...freeUser, plan: 'premium', isPremium: true };

const pastedJob = (n: number) => ({
  jobPosition: `Engineer ${n}`,
  companyName: 'Acme',
  jobDescription: 'Build NestJS services for payments.',
});

function setup(usage = { resumes: 0, batchRunsAllowed: true }) {
  const rateLimitService = {
    checkRateLimit: jest.fn((_ctx: unknown, feature: FeatureType) =>
      Promise.resolve(
        feature === FeatureType.RESUME_GENERATION
          ? {
              currentUsage: usage.resumes,
              limit: 3,
              remaining: 3 - usage.resumes,
              allowed: usage.resumes < 3,
            }
          : {
              currentUsage: 0,
              limit: 10,
              remaining: 10,
              allowed: usage.batchRunsAllowed,
            },
      ),
    ),
    recordUsage: jest.fn().mockResolvedValue(undefined),
  };
  let savedJobs = 0;
  const jobPageService = {
    createJob: jest.fn(
      (input: {
        jobPosition: string;
        companyName: string;
        jobDescription: string;
      }) =>
        Promise.resolve({
          job: {
            id: `job-app-${++savedJobs}`,
            job_position: input.jobPosition,
            company_name: input.companyName,
            job_description: input.jobDescription,
          },
        }),
    ),
  };
  const jobTailoringLink = {
    assertOwnedJob: jest.fn((id: string, userId: string) =>
      id.startsWith('mine')
        ? Promise.resolve({
            id,
            job_position: 'Dev',
            company_name: 'Acme',
            job_description: 'x'.repeat(40),
            user_id: userId,
          })
        : Promise.reject(new NotFoundException('Job not found')),
    ),
  };
  const batchService = {
    assertTemplateExists: jest.fn().mockResolvedValue(undefined),
    enqueueBatch: jest.fn(
      (args: { jobs: Array<{ jobApplicationId: string }> }) =>
        Promise.resolve({
          kind: 'enqueued',
          batchId: 'run-1',
          totalJobs: args.jobs.length,
          jobs: args.jobs.map((job, i) => ({
            id: `rj-${i}`,
            jobApplicationId: job.jobApplicationId,
          })),
        }),
    ),
    retryFailedJob: jest
      .fn()
      .mockResolvedValue({ ok: true, jobId: 'rj-0', retryCount: 1 }),
  };
  const runRepo = {
    findOne: jest.fn(({ where }: { where: { user_id: string } }) =>
      Promise.resolve(
        where.user_id === 'user-a' ? { id: 'run-1', user_id: 'user-a' } : null,
      ),
    ),
    update: jest.fn().mockResolvedValue({ affected: 0 }),
    query: jest.fn().mockResolvedValue([]),
  };
  const jobRepo = {
    findOne: jest
      .fn()
      .mockResolvedValue({ id: 'rj-0', job_application_id: 'job-app-1' }),
    update: jest.fn().mockResolvedValue({ affected: 1 }),
  };
  const lifecycle = { finishRunIfDone: jest.fn() };
  const events = { publishRunEvent: jest.fn() };
  const credit = { charge: jest.fn() };
  const snapshotBuilder = {
    build: jest.fn().mockResolvedValue([{ runId: 'run-1', jobs: [] }]),
  };
  const resumeReads = { dismiss: jest.fn().mockResolvedValue(false) };
  const service = new TailoringRunsService(
    runRepo as never,
    jobRepo as never,
    batchService as never,
    lifecycle as never,
    events as never,
    snapshotBuilder as never,
    new TailoringRunQuotaService(rateLimitService as never, credit as never),
    new TailoringRunJobsResolver(
      jobTailoringLink as never,
      jobPageService as never,
    ),
    resumeReads as never,
  );
  return {
    service,
    rateLimitService,
    jobPageService,
    batchService,
    jobRepo,
    runRepo,
    lifecycle,
    events,
    credit,
  };
}

describe('TailoringRunsService (J4)', () => {
  it('Free with 2 jobs → 403 before anything is saved or queued', async () => {
    const { service, jobPageService, batchService } = setup();
    const outcome = service.createRun({
      userContext: freeUser,
      jobs: [pastedJob(1), pastedJob(2)],
      templateId: 't',
      acknowledgeLowFit: false,
    });
    await expect(outcome).rejects.toBeInstanceOf(ForbiddenException);
    await expect(outcome).rejects.toMatchObject({
      response: expect.objectContaining({
        errorCode: ERROR_CODES.PREMIUM_REQUIRED,
      }),
    });
    expect(jobPageService.createJob).not.toHaveBeenCalled();
    expect(batchService.enqueueBatch).not.toHaveBeenCalled();
  });

  it('Free with 1 pasted job: saves it as a job first, queues it, no batch run used', async () => {
    const {
      service,
      jobPageService,
      batchService,
      rateLimitService,
      events,
      credit,
    } = setup();
    const outcome = await service.createRun({
      userContext: freeUser,
      jobs: [pastedJob(1)],
      templateId: 't',
      acknowledgeLowFit: false,
    });
    expect(jobPageService.createJob).toHaveBeenCalledTimes(1);
    expect(batchService.enqueueBatch).toHaveBeenCalledWith(
      expect.objectContaining({
        jobs: [
          expect.objectContaining({
            jobApplicationId: 'job-app-1',
            jobPosition: 'Engineer 1',
          }),
        ],
      }),
    );
    expect(outcome).toEqual({
      kind: 'enqueued',
      runId: 'run-1',
      jobs: [{ id: 'rj-0', jobApplicationId: 'job-app-1' }],
    });
    expect(rateLimitService.recordUsage).not.toHaveBeenCalled();
    expect(credit.charge).not.toHaveBeenCalled();
    expect(events.publishRunEvent).toHaveBeenCalledWith(
      'user-a',
      TAILORING_RUN_SSE_EVENTS.RUN_CREATED,
      expect.anything(),
    );
  });

  it('unknown template → 400 before any pasted job is saved', async () => {
    const { service, batchService, jobPageService } = setup();
    batchService.assertTemplateExists.mockRejectedValue(
      new BadRequestException(
        'That template does not exist',
        ERROR_CODES.RESUME_TEMPLATE_NOT_FOUND,
      ),
    );
    await expect(
      service.createRun({
        userContext: proUser,
        jobs: [pastedJob(1)],
        templateId: 'nope',
        acknowledgeLowFit: false,
      }),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(jobPageService.createJob).not.toHaveBeenCalled();
    expect(batchService.enqueueBatch).not.toHaveBeenCalled();
  });

  it('Pro with 3 jobs uses one batch run', async () => {
    const { service, credit } = setup();
    await service.createRun({
      userContext: proUser,
      jobs: [pastedJob(1), { jobApplicationId: 'mine-1' }, pastedJob(3)],
      templateId: 't',
      acknowledgeLowFit: false,
    });
    expect(credit.charge).toHaveBeenCalledWith(proUser, 'run-1');
  });

  it('refuses a run that would go over the tailored-resume limit', async () => {
    const { service } = setup({ resumes: 2, batchRunsAllowed: true });
    await expect(
      service.createRun({
        userContext: proUser,
        jobs: [pastedJob(1), pastedJob(2)],
        templateId: 't',
        acknowledgeLowFit: false,
      }),
    ).rejects.toMatchObject({
      response: expect.objectContaining({
        errorCode: ERROR_CODES.RATE_LIMIT_EXCEEDED,
      }),
    });
  });

  it('refuses a Pro batch run when the monthly batch runs are used up', async () => {
    const { service } = setup({ resumes: 0, batchRunsAllowed: false });
    await expect(
      service.createRun({
        userContext: proUser,
        jobs: [pastedJob(1), pastedJob(2)],
        templateId: 't',
        acknowledgeLowFit: false,
      }),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });

  it("404 for another user's job, checked before any pasted job is saved", async () => {
    const { service, jobPageService } = setup();
    await expect(
      service.createRun({
        userContext: proUser,
        jobs: [pastedJob(1), { jobApplicationId: 'theirs-1' }],
        templateId: 't',
        acknowledgeLowFit: false,
      }),
    ).rejects.toBeInstanceOf(NotFoundException);
    expect(jobPageService.createJob).not.toHaveBeenCalled();
  });

  it('only the owner sees, cancels or retries a run (404 otherwise)', async () => {
    const { service } = setup();
    await expect(service.getRun('run-1', 'user-b')).rejects.toBeInstanceOf(
      NotFoundException,
    );
    await expect(
      service.cancelQueuedJob('run-1', 'rj-0', 'user-b'),
    ).rejects.toBeInstanceOf(NotFoundException);
    await expect(
      service.retryJob('run-1', 'rj-0', { ...freeUser, userId: 'user-b' }),
    ).rejects.toBeInstanceOf(NotFoundException);
  });

  it('retry re-checks the quota and reopens the run', async () => {
    const out = setup({ resumes: 3, batchRunsAllowed: true });
    await expect(
      out.service.retryJob('run-1', 'rj-0', freeUser),
    ).rejects.toBeInstanceOf(ForbiddenException);
    expect(out.batchService.retryFailedJob).not.toHaveBeenCalled();

    const ok = setup();
    await ok.service.retryJob('run-1', 'rj-0', freeUser);
    expect(ok.batchService.retryFailedJob).toHaveBeenCalledWith(
      'run-1',
      'rj-0',
      'user-a',
      { reopenRun: true },
    );
    expect(ok.events.publishRunEvent).toHaveBeenCalledWith(
      'user-a',
      TAILORING_RUN_SSE_EVENTS.JOB_QUEUED,
      expect.anything(),
    );
  });

  it('retrying in a refunded run needs a batch run left (it will take it again)', async () => {
    const { service, runRepo, batchService } = setup({
      resumes: 0,
      batchRunsAllowed: false,
    });
    runRepo.findOne.mockResolvedValue({
      id: 'run-1',
      user_id: 'user-a',
      batch_credit: 'refunded',
    } as never);
    await expect(
      service.retryJob('run-1', 'rj-0', proUser),
    ).rejects.toBeInstanceOf(ForbiddenException);
    expect(batchService.retryFailedJob).not.toHaveBeenCalled();
  });

  it('cancels a queued job: one fewer job in the run, then finishes the run if done', async () => {
    const { service, runRepo, lifecycle, events } = setup();
    await service.cancelQueuedJob('run-1', 'rj-0', 'user-a');
    expect(runRepo.query).toHaveBeenCalledWith(
      expect.stringContaining('total_jobs = total_jobs - 1'),
      ['run-1'],
    );
    expect(events.publishRunEvent).toHaveBeenCalledWith(
      'user-a',
      TAILORING_RUN_SSE_EVENTS.JOB_CANCELLED,
      expect.anything(),
    );
    expect(lifecycle.finishRunIfDone).toHaveBeenCalledWith('run-1');
  });

  it('409 when the job already started', async () => {
    const { service, jobRepo } = setup();
    jobRepo.update.mockResolvedValue({ affected: 0 });
    await expect(
      service.cancelQueuedJob('run-1', 'rj-0', 'user-a'),
    ).rejects.toBeInstanceOf(ConflictException);
  });

  it('dismiss: 404 when neither a run nor a resume read of the user', async () => {
    const { service } = setup();
    await expect(service.dismiss('run-x', 'user-a')).rejects.toBeInstanceOf(
      NotFoundException,
    );
  });
});
