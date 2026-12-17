import { INTERCEPTORS_METADATA } from '@nestjs/common/constants';
import { Reflector } from '@nestjs/core';
import { lastValueFrom, of } from 'rxjs';
import type { Response } from 'express';
import { ResumeTailoringController } from './resume-tailoring.controller';
import { UsageTrackingInterceptor } from '../rate-limit/usage-tracking.interceptor';
import { RATE_LIMIT_FEATURE_KEY } from '../rate-limit/rate-limit.guard';
import { FeatureType } from '../../database/entities/usage-tracking.entity';
import { JobRelevanceVerdict } from '../job-relevance/enums/job-relevance-verdict.enum';
import type { GenerateTailoredResumeDto } from './dtos/generate-tailored-resume.dto';
import type { RequestWithUserContext } from '../../shared/interfaces/request-user.interface';

const userContext = {
  userId: 'user-a',
  userType: 'registered',
  plan: 'freemium',
  isPremium: false,
  ipAddress: '127.0.0.1',
  userAgent: 'jest',
};

const dto = {
  jobDescription: 'Build NestJS services',
  jobPosition: 'Engineer',
  companyName: 'Acme',
  templateId: 'template-1',
} as GenerateTailoredResumeDto;

const pdfResult = {
  kind: 'pdf',
  pdfContent: Buffer.from('pdf').toString('base64'),
  filename: 'resume.pdf',
  resumeGenerationId: 'gen-1',
  tailoringMode: 'standard',
  keywordsAdded: 1,
  sectionsOptimized: 1,
  achievementsQuantified: 0,
  matchScoreBefore: 40,
  matchScoreAfter: 70,
  matchScoreDelta: 30,
  matchScore: {},
  atsChecksPassed: 5,
  atsChecksTotal: 6,
  bulletsQuantifiedBefore: 1,
  bulletsQuantifiedAfter: 2,
  bulletsQuantifiedTotal: 4,
};

const lowFitResult = {
  kind: 'low_fit_warning',
  relevance: { score: 20, verdict: JobRelevanceVerdict.LOW },
};

function buildResponse() {
  const res = {
    setHeader: jest.fn(),
    set: jest.fn(),
    status: jest.fn(),
    json: jest.fn(),
    end: jest.fn(),
  };
  res.status.mockReturnValue(res);
  return res;
}

describe('POST /resume-tailoring/generate usage', () => {
  let orchestrator: { generateOptimizedResume: jest.Mock };
  let rateLimitService: { recordUsage: jest.Mock };
  let controller: ResumeTailoringController;

  const generate = (res: ReturnType<typeof buildResponse>) =>
    controller.generateTailoredResume(
      dto,
      undefined,
      { userContext } as unknown as RequestWithUserContext,
      res as unknown as Response,
    );

  beforeEach(() => {
    orchestrator = { generateOptimizedResume: jest.fn() };
    rateLimitService = { recordUsage: jest.fn().mockResolvedValue(undefined) };
    controller = new ResumeTailoringController(
      {} as never,
      orchestrator as never,
      {} as never,
      {} as never,
      {} as never,
      rateLimitService as never,
      { countsFor: jest.fn().mockResolvedValue(null) } as never,
    );
  });

  it('UsageTrackingInterceptor charges a @Res() handler even when it sent no resume', async () => {
    const reflector = new Reflector();
    jest
      .spyOn(reflector, 'get')
      .mockImplementation((key: unknown) =>
        key === RATE_LIMIT_FEATURE_KEY
          ? FeatureType.RESUME_GENERATION
          : undefined,
      );
    const interceptor = new UsageTrackingInterceptor(
      reflector,
      rateLimitService as never,
    );
    const context = {
      switchToHttp: () => ({ getRequest: () => ({ userContext }) }),
      getHandler: () => undefined,
    };

    // A @Res() handler resolves with `undefined` whether it wrote a PDF or a
    // low-fit JSON body, so the interceptor cannot tell them apart.
    await lastValueFrom(
      interceptor.intercept(context as never, { handle: () => of(undefined) }),
    );

    expect(rateLimitService.recordUsage).toHaveBeenCalledTimes(1);
  });

  it('does not use the blanket UsageTrackingInterceptor (it charges every 200)', () => {
    const interceptors: unknown[] =
      Reflect.getMetadata(
        INTERCEPTORS_METADATA,
        ResumeTailoringController.prototype.generateTailoredResume,
      ) ?? [];

    expect(interceptors).not.toContain(UsageTrackingInterceptor);
  });

  it('does not use a credit when the answer is a low-fit warning', async () => {
    orchestrator.generateOptimizedResume.mockResolvedValue(lowFitResult);
    const res = buildResponse();

    await generate(res);

    expect(res.json).toHaveBeenCalled();
    expect(rateLimitService.recordUsage).not.toHaveBeenCalled();
  });

  it('uses one credit when a resume PDF is produced', async () => {
    orchestrator.generateOptimizedResume.mockResolvedValue(pdfResult);
    const res = buildResponse();

    await generate(res);

    expect(res.end).toHaveBeenCalled();
    expect(rateLimitService.recordUsage).toHaveBeenCalledTimes(1);
    expect(rateLimitService.recordUsage).toHaveBeenCalledWith(
      userContext,
      FeatureType.RESUME_GENERATION,
    );
  });

  it('still delivers the PDF when recording usage fails', async () => {
    orchestrator.generateOptimizedResume.mockResolvedValue(pdfResult);
    rateLimitService.recordUsage.mockRejectedValue(new Error('db down'));
    const res = buildResponse();

    await expect(generate(res)).resolves.toBeUndefined();
    expect(res.end).toHaveBeenCalled();
  });
});
