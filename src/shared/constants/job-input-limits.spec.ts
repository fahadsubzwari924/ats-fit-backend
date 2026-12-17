import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { JOB_INPUT_LIMITS } from './job-input-limits.constants';
import { GenerateTailoredResumeDto } from '../../modules/resume-tailoring/dtos/generate-tailored-resume.dto';
import { CheckJobRelevanceDto } from '../../modules/resume-tailoring/dtos/check-job-relevance.dto';
import { EnqueueBatchV2JobDto } from '../../modules/resume-tailoring/batch-tailoring-v2/dto/enqueue-batch-v2.dto';
import { CreateJobDto } from '../../modules/jobs/dtos/create-job.dto';
import { TailoringRunJobDto } from '../../modules/resume-tailoring/batch-tailoring-v2/dto/create-tailoring-run.dto';
import { BasicInputValidationRule } from '../../modules/resume-tailoring/validation/basic-input-validation.rule';
import type { ResumeValidationContext } from '../../modules/resume-tailoring/interfaces/resume-validation-context.interface';

type DtoClass = new () => object;

const TEMPLATE_ID = '123e4567-e89b-42d3-a456-426614174000';

const baseBody = {
  jobPosition: 'Backend Engineer',
  companyName: 'Acme',
  templateId: TEMPLATE_ID,
};

const DTOS: Array<[string, DtoClass, Record<string, unknown>]> = [
  ['GenerateTailoredResumeDto', GenerateTailoredResumeDto, baseBody],
  ['CheckJobRelevanceDto', CheckJobRelevanceDto, baseBody],
  ['EnqueueBatchV2JobDto', EnqueueBatchV2JobDto, baseBody],
  ['CreateJobDto', CreateJobDto, baseBody],
  ['TailoringRunJobDto (pasted job)', TailoringRunJobDto, baseBody],
];

async function descriptionErrors(
  dtoClass: DtoClass,
  body: Record<string, unknown>,
  length: number,
): Promise<string[]> {
  const dto = plainToInstance(dtoClass, {
    ...body,
    jobDescription: 'x'.repeat(length),
  });
  const errors = await validate(dto);
  return errors.map((error) => error.property);
}

describe('Job input limits (J8)', () => {
  const { DESCRIPTION_MIN_LENGTH: MIN, DESCRIPTION_MAX_LENGTH: MAX } =
    JOB_INPUT_LIMITS;

  it('is 20 to 20,000 characters for a description', () => {
    expect([MIN, MAX]).toEqual([20, 20_000]);
  });

  describe.each(DTOS)('%s', (_name, dtoClass, body) => {
    it.each([
      [MIN - 1, false],
      [MIN, true],
      [MAX, true],
      [MAX + 1, false],
    ])('description of %i chars valid: %s', async (length, isValid) => {
      const errors = await descriptionErrors(dtoClass, body, length);
      const hasDescriptionError = errors
        .filter((property) => property !== 'templateId')
        .includes('jobDescription');
      expect(hasDescriptionError).toBe(!isValid);
    });
  });

  describe('BasicInputValidationRule (worker-side check)', () => {
    const rule = new BasicInputValidationRule();
    const check = (length: number) =>
      rule.validate({
        input: { ...baseBody, jobDescription: 'x'.repeat(length) },
      } as unknown as ResumeValidationContext);

    it.each([
      [MIN - 1, false],
      [MIN, true],
      [MAX, true],
      [MAX + 1, false],
    ])('description of %i chars valid: %s', async (length, isValid) => {
      const outcome = await check(length);
      expect(outcome.isValid).toBe(isValid);
    });
  });

  it('a run job given by jobApplicationId needs no pasted fields', async () => {
    const dto = plainToInstance(TailoringRunJobDto, {
      jobApplicationId: TEMPLATE_ID,
    });
    expect(await validate(dto)).toHaveLength(0);
  });
});
