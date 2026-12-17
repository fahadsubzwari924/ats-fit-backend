import 'reflect-metadata';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { RequestMethod } from '@nestjs/common';
import { METHOD_METADATA, PATH_METADATA } from '@nestjs/common/constants';
import { GenerateCoverLetterDto } from '../dtos/generate-cover-letter.dto';
import { ResumeTailoringController } from '../resume-tailoring.controller';
import { RATE_LIMIT_FEATURE_KEY } from '../../rate-limit/rate-limit.guard';
import { CoverLetterController } from './cover-letter.controller';
import { CoverLetterStatus } from './enums/cover-letter-status.enum';
import { UpdateCoverLetterDto } from './dto/update-cover-letter.dto';

const routesOf = (controller: { prototype: object }): string[] =>
  Object.getOwnPropertyNames(controller.prototype)
    .filter((name) => name !== 'constructor')
    .map((name) => (controller.prototype as Record<string, unknown>)[name])
    .filter((handler): handler is object => typeof handler === 'function')
    .filter((handler) => Reflect.hasMetadata(PATH_METADATA, handler))
    .map(
      (handler) =>
        `${RequestMethod[Reflect.getMetadata(METHOD_METADATA, handler) as number]} ${Reflect.getMetadata(PATH_METADATA, handler) as string}`,
    );

const whitelist = { whitelist: true, forbidNonWhitelisted: true };

describe('CoverLetterController', () => {
  it('owns the letter routes; the old controller has none left', () => {
    expect(routesOf(CoverLetterController).sort()).toEqual([
      'GET :generationId',
      'GET :generationId/download',
      'PATCH :generationId',
      'POST /',
    ]);
    expect(
      routesOf(ResumeTailoringController).filter((route) =>
        route.includes('cover-letter'),
      ),
    ).toEqual([]);
  });

  it('POST has no rate-limit guard metadata (an existing letter passes)', () => {
    expect(
      Reflect.getMetadata(
        RATE_LIMIT_FEATURE_KEY,
        CoverLetterController.prototype.write,
      ),
    ).toBeUndefined();
  });

  it('L4: the standalone job-description mode is gone', async () => {
    const standalone = plainToInstance(GenerateCoverLetterDto, {
      jobPosition: 'Engineer',
      companyName: 'Acme',
      jobDescription: 'A long enough job description for the old mode.',
    });
    const errors = await validate(standalone, whitelist);
    expect(errors.map((error) => error.property).sort()).toEqual([
      'companyName',
      'jobDescription',
      'jobPosition',
      'resumeGenerationId',
    ]);
  });

  it('PATCH body: version and paragraphs validated', async () => {
    const ok = plainToInstance(UpdateCoverLetterDto, {
      version: 2,
      opening: 'Hi.',
      body: ['One.'],
    });
    expect(await validate(ok, whitelist)).toEqual([]);
    const bad = plainToInstance(UpdateCoverLetterDto, {
      version: 0,
      body: [],
      closing: 'x'.repeat(2001),
    });
    expect(
      (await validate(bad, whitelist)).map((error) => error.property).sort(),
    ).toEqual(['body', 'closing', 'version']);
  });

  it('POST answers 202 while writing, 200 when ready', async () => {
    const writing = {
      write: jest
        .fn()
        .mockResolvedValueOnce({ status: CoverLetterStatus.WRITING })
        .mockResolvedValueOnce({ status: CoverLetterStatus.READY }),
    };
    const controller = new CoverLetterController(
      writing as never,
      {} as never,
      {} as never,
      {} as never,
    );
    const res = { status: jest.fn() };
    const req = { userContext: { userId: 'u' } };
    const dto = { resumeGenerationId: 'g' };
    await controller.write(dto, req as never, res as never);
    await controller.write(dto, req as never, res as never);
    expect(res.status.mock.calls).toEqual([[202], [200]]);
  });

  it('PATCH without a version (body or If-Match) is 400', async () => {
    const controller = new CoverLetterController(
      {} as never,
      {} as never,
      { edit: jest.fn() } as never,
      {} as never,
    );
    await expect(
      controller.edit(
        'g',
        { opening: 'Hi.' },
        undefined,
        { userContext: { userId: 'u' } } as never,
        { setHeader: jest.fn() } as never,
      ),
    ).rejects.toMatchObject({ status: 400 });
  });
});
