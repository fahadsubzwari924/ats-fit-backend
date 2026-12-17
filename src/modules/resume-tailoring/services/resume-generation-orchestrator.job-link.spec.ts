import { ResumeGenerationOrchestratorService } from './resume-generation-orchestrator.service';
import { NotFoundException } from '../../../shared/exceptions/custom-http-exceptions';
import { UserType } from '../../../database/entities/user.entity';

describe('ResumeGenerationOrchestratorService job link', () => {
  it("rejects another user's job before any scoring or tailoring", async () => {
    const jobRelevanceService = { score: jest.fn() };
    const enrichmentService = { getProfileForUser: jest.fn() };
    const jobTailoringLink = {
      assertOwnedJob: jest
        .fn()
        .mockRejectedValue(new NotFoundException('Job not found')),
    };
    const unused = {} as never;
    const orchestrator = new ResumeGenerationOrchestratorService(
      unused,
      unused,
      unused,
      unused,
      unused,
      unused,
      unused,
      unused,
      unused,
      unused,
      unused,
      unused,
      jobRelevanceService as never,
      enrichmentService as never,
      unused,
      unused,
      jobTailoringLink as never,
    );

    await expect(
      orchestrator.generateOptimizedResume({
        jobDescription: 'x'.repeat(80),
        jobPosition: 'Engineer',
        companyName: 'Acme',
        templateId: 'template-1',
        userContext: {
          userId: 'user-a',
          userType: UserType.REGISTERED,
          plan: 'premium',
        },
        jobApplicationId: 'someone-elses-job',
      }),
    ).rejects.toBeInstanceOf(NotFoundException);

    expect(jobTailoringLink.assertOwnedJob).toHaveBeenCalledWith(
      'someone-elses-job',
      'user-a',
    );
    expect(enrichmentService.getProfileForUser).not.toHaveBeenCalled();
    expect(jobRelevanceService.score).not.toHaveBeenCalled();
  });
});
