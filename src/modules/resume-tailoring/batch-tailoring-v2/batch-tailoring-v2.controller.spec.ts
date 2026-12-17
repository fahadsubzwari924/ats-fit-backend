import { HttpStatus } from '@nestjs/common';
import { INTERCEPTORS_METADATA } from '@nestjs/common/constants';
import type { Response } from 'express';
import { BatchTailoringV2Controller } from './batch-tailoring-v2.controller';
import { BatchRunCreditService } from './batch-run-credit.service';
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
      new BatchRunCreditService(
        { update: jest.fn().mockResolvedValue(undefined) } as never,
        rateLimitService as never,
      ),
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

describe('GET /resume-tailoring/batch/v2/:batchId/events', () => {
  it('sends batch_completed, then ends the stream', async () => {
    const { BatchTailoringV2EventsGateway } =
      await import('./batch-tailoring-v2.events.gateway');
    const { BATCH_V2_SSE_EVENT_NAMES } =
      await import('./constants/batch-tailoring-v2.constants');
    const { firstValueFrom, toArray } = await import('rxjs');
    const gateway = new BatchTailoringV2EventsGateway();
    const controller = new BatchTailoringV2Controller(
      {
        getSnapshot: jest
          .fn()
          .mockResolvedValue({ batchId: 'b1', status: 'processing' }),
      } as never,
      gateway,
      {} as never,
      {} as never,
    );
    const stream = await controller.stream('b1', {
      userContext,
    } as unknown as RequestWithUserContext);
    const all = firstValueFrom(stream.pipe(toArray()));
    gateway.publish({
      batchId: 'b1',
      eventName: BATCH_V2_SSE_EVENT_NAMES.JOB_COMPLETED,
      data: {},
      eventId: 1,
    });
    gateway.publish({
      batchId: 'b1',
      eventName: BATCH_V2_SSE_EVENT_NAMES.BATCH_COMPLETED,
      data: {},
      eventId: 2,
    });

    expect((await all).map((message) => message.type)).toEqual([
      BATCH_V2_SSE_EVENT_NAMES.SNAPSHOT,
      BATCH_V2_SSE_EVENT_NAMES.JOB_COMPLETED,
      BATCH_V2_SSE_EVENT_NAMES.BATCH_COMPLETED,
    ]);
  });
});
