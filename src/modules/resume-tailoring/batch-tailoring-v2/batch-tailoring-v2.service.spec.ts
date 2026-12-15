import { BatchTailoringV2Service } from './batch-tailoring-v2.service';
import { JobRelevanceVerdict } from '../../job-relevance/enums/job-relevance-verdict.enum';
import { UserType } from '../../../database/entities/user.entity';
import type { UserContext } from '../interfaces/user-context.interface';

const userContext: UserContext = {
  userId: 'user-a',
  userType: UserType.REGISTERED,
  plan: 'premium',
  isPremium: true,
};

describe('BatchTailoringV2Service low-fit preflight', () => {
  it('scores each job with the full user context and the active extract id', async () => {
    const jobRelevanceService = {
      score: jest.fn().mockResolvedValue({ verdict: JobRelevanceVerdict.LOW }),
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
});
