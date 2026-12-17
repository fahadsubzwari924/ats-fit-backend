import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { CreateJobDto } from './create-job.dto';

async function validateBody(body: Record<string, unknown>) {
  const dto = plainToInstance(CreateJobDto, body);
  const errors = await validate(dto, {
    whitelist: true,
    forbidNonWhitelisted: true,
  });
  return { dto, errors };
}

describe('CreateJobDto', () => {
  const jobDescription = 'We are hiring a backend engineer. '.repeat(3);

  it('accepts a body without position and company', async () => {
    const { errors, dto } = await validateBody({ jobDescription });

    expect(errors).toHaveLength(0);
    expect(dto.jobPosition).toBeUndefined();
    expect(dto.companyName).toBeUndefined();
  });

  it('treats blank position and company as not given', async () => {
    const { errors, dto } = await validateBody({
      jobDescription,
      jobPosition: '   ',
      companyName: '',
    });

    expect(errors).toHaveLength(0);
    expect(dto.jobPosition).toBeUndefined();
    expect(dto.companyName).toBeUndefined();
  });

  it('keeps the length limits when they are given', async () => {
    const { errors } = await validateBody({
      jobDescription,
      jobPosition: 'x',
      companyName: 'y'.repeat(101),
    });

    expect(errors.map((error) => error.property).sort()).toEqual([
      'companyName',
      'jobPosition',
    ]);
  });

  it('trims given values', async () => {
    const { errors, dto } = await validateBody({
      jobDescription,
      jobPosition: '  Backend Engineer ',
      companyName: ' Acme ',
    });

    expect(errors).toHaveLength(0);
    expect(dto.jobPosition).toBe('Backend Engineer');
    expect(dto.companyName).toBe('Acme');
  });
});
