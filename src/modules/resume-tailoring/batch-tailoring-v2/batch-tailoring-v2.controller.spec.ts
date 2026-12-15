import { HttpStatus } from '@nestjs/common';
import { INTERCEPTORS_METADATA } from '@nestjs/common/constants';
import type { Response } from 'express';
import { BatchTailoringV2Controller } from './batch-tailoring-v2.controller';
import { UsageTrackingInterceptor } from '../../rate-limit/usage-tracking.interceptor';
import { FeatureType } from '../../../database/entities/usage-tracking.entity';
import type { EnqueueBatchV2Dto } from './dto/enqueue-batch-v2.dto';
import type { RequestWithUserContext } from '../../../shared/interfaces/request-user.interface';

const userContext = {
  userId: 'user-a',
  userType: 'registered',
  plan: 'premium',
  isPremium: true,
  ipAddress: '127.0.0.1',
  userAgent: 'jest',
};

const dto = {
  jobs: [
    {
      jobPosition: 'Engineer',
      companyName: 'Acme',
      jobDescription: 'Build NestJS services',
    },
  ],
  templateId: 'template-1',
} as EnqueueBatchV2Dto;

function buildResponse() {
  const res = { status: jest.fn(), json: jest.fn() };
  res.status.mockReturnValue(res);
  return res;
}

describe('POST /resume-tailoring/batch/v2/generate usage', () => {
  let batchService: { enqueueBatch: jest.Mock };
  let rateLimitService: { checkRateLimit: jest.Mock; recordUsage: jest.Mock };
  let controller: BatchTailoringV2Controller;

  const enqueue = (res: ReturnType<typeof buildResponse>) =>
    controller.enqueue(
      dto,
      { userContext } as unknown as RequestWithUserContext,
      res as unknown as Response,
    );

  beforeEach(() => {
    batchService = { enqueueBatch: jest.fn() };
    rateLimitService = {
      checkRateLimit: jest
        .fn()
        .mockResolvedValue({ currentUsage: 0, limit: 30, remaining: 30 }),
      recordUsage: jest.fn().mockResolvedValue(undefined),
    };
    controller = new BatchTailoringV2Controller(
      batchService as never,
      {} as never,
      rateLimitService as never,
    );
  });

  it('does not use the blanket UsageTrackingInterceptor (it charges every 200)', () => {
    const interceptors: unknown[] =
      Reflect.getMetadata(
        INTERCEPTORS_METADATA,
        BatchTailoringV2Controller.prototype.enqueue,
      ) ?? [];

    expect(interceptors).not.toContain(UsageTrackingInterceptor);
  });

  it('does not use a batch credit when the answer is a low-fit warning', async () => {
    batchService.enqueueBatch.mockResolvedValue({
      kind: 'low_fit_warning',
      jobs: [],
    });
    const res = buildResponse();

    await enqueue(res);

    expect(res.status).toHaveBeenCalledWith(HttpStatus.OK);
    expect(rateLimitService.recordUsage).not.toHaveBeenCalled();
  });

  it('uses one batch credit when the batch is enqueued', async () => {
    batchService.enqueueBatch.mockResolvedValue({
      kind: 'enqueued',
      batchId: 'batch-1',
      totalJobs: 1,
    });
    const res = buildResponse();

    await enqueue(res);

    expect(res.status).toHaveBeenCalledWith(HttpStatus.ACCEPTED);
    expect(rateLimitService.recordUsage).toHaveBeenCalledTimes(1);
    expect(rateLimitService.recordUsage).toHaveBeenCalledWith(
      userContext,
      FeatureType.RESUME_BATCH_GENERATION,
    );
  });
});
