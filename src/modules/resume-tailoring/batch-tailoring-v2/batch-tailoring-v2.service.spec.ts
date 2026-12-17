import { ERROR_CODES } from '../../../shared/constants/error-codes';
import { BatchTailoringV2Service } from './batch-tailoring-v2.service';
import { JobRelevanceVerdict } from '../../job-relevance/enums/job-relevance-verdict.enum';
import { UserType } from '../../../database/entities/user.entity';
import type { UserContext } from '../interfaces/user-context.interface';
import { NotFoundException } from '../../../shared/exceptions/custom-http-exceptions';

const userContext: UserContext = {
  userId: 'user-a',
  userType: UserType.REGISTERED,
  plan: 'premium',
  isPremium: true,
};

const templateExists = {
  validateTemplateExists: jest.fn().mockResolvedValue(true),
};

describe('BatchTailoringV2Service low-fit preflight', () => {
  it('scores each job with the full user context and the active extract id', async () => {
    const jobRelevanceService = {
      score: jest
        .fn()
        .mockResolvedValue({ score: 30, verdict: JobRelevanceVerdict.LOW }),
    };
    const enrichmentService = {
      getProfileForUser: jest.fn().mockResolvedValue({
        version: 3,
        enrichedContent: {},
        extractedResumeContentId: 'extract-1',
      }),
    };
    const service = new BatchTailoringV2Service(
      {} as never,
      {} as never,
      {} as never,
      {} as never,
      {} as never,
      jobRelevanceService as never,
      enrichmentService as never,
      { assertOwnedJob: jest.fn() } as never,
      {} as never,
      templateExists as never,
    );

    const outcome = await service.enqueueBatch({
      userContext,
      jobs: [
        {
          jobPosition: 'Engineer',
          companyName: 'Acme',
          jobDescription: 'Build things',
        },
      ],
      templateId: 'template-1',
    });

    expect(outcome.kind).toBe('low_fit_warning');
    expect(jobRelevanceService.score).toHaveBeenCalledWith(
      expect.objectContaining({
        userContext,
        profile: expect.objectContaining({
          kind: 'enriched',
          profileVersion: 3,
          extractId: 'extract-1',
        }),
      }),
    );
  });

  it("rejects a job id that is not the caller's before scoring or saving", async () => {
    const jobRelevanceService = { score: jest.fn() };
    const dataSource = { transaction: jest.fn() };
    const jobTailoringLink = {
      assertOwnedJob: jest
        .fn()
        .mockRejectedValue(new NotFoundException('Job not found')),
    };
    const service = new BatchTailoringV2Service(
      {} as never,
      {} as never,
      {} as never,
      {} as never,
      dataSource as never,
      jobRelevanceService as never,
      {} as never,
      jobTailoringLink as never,
      {} as never,
      templateExists as never,
    );

    await expect(
      service.enqueueBatch({
        userContext,
        jobs: [
          {
            jobPosition: 'Engineer',
            companyName: 'Acme',
            jobDescription: 'Build things',
            jobApplicationId: 'someone-elses-job',
          },
        ],
        templateId: 'template-1',
      }),
    ).rejects.toBeInstanceOf(NotFoundException);

    expect(jobTailoringLink.assertOwnedJob).toHaveBeenCalledWith(
      'someone-elses-job',
      'user-a',
    );
    expect(jobRelevanceService.score).not.toHaveBeenCalled();
    expect(dataSource.transaction).not.toHaveBeenCalled();
  });

  it('warns for a Not recommended score even when the verdict says medium', async () => {
    const service = new BatchTailoringV2Service(
      {} as never,
      {} as never,
      {} as never,
      {} as never,
      {} as never,
      {
        score: jest.fn().mockResolvedValue({
          score: 60,
          verdict: JobRelevanceVerdict.MEDIUM,
        }),
      } as never,
      { getProfileForUser: jest.fn().mockResolvedValue(null) } as never,
      { assertOwnedJob: jest.fn() } as never,
      {} as never,
      templateExists as never,
    );

    const outcome = await service.enqueueBatch({
      userContext,
      jobs: [
        {
          jobPosition: 'Engineer',
          companyName: 'Acme',
          jobDescription: 'Build things',
        },
      ],
      templateId: 'template-1',
    });

    expect(outcome.kind).toBe('low_fit_warning');
  });

  it('refuses an unknown template before scoring or saving', async () => {
    const jobRelevanceService = { score: jest.fn() };
    const dataSource = { transaction: jest.fn() };
    const service = new BatchTailoringV2Service(
      {} as never,
      {} as never,
      {} as never,
      {} as never,
      dataSource as never,
      jobRelevanceService as never,
      {} as never,
      { assertOwnedJob: jest.fn() } as never,
      {} as never,
      { validateTemplateExists: jest.fn().mockResolvedValue(false) } as never,
    );

    await expect(
      service.enqueueBatch({
        userContext,
        jobs: [
          {
            jobPosition: 'Engineer',
            companyName: 'Acme',
            jobDescription: 'Build things',
          },
        ],
        templateId: 'missing',
      }),
    ).rejects.toMatchObject({
      response: expect.objectContaining({
        errorCode: ERROR_CODES.RESUME_TEMPLATE_NOT_FOUND,
      }),
    });
    expect(jobRelevanceService.score).not.toHaveBeenCalled();
    expect(dataSource.transaction).not.toHaveBeenCalled();
  });
});
