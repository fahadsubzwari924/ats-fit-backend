import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { SignUpDto } from './sign-up.dto';

const validateSignUp = async (body: Record<string, unknown>) => {
  const dto = plainToInstance(SignUpDto, body);
  const errors = await validate(dto);
  return { dto, fields: errors.map((e) => e.property) };
};

describe('SignUpDto – full_name is optional (O1)', () => {
  const base = { email: 'new@x.com', password: 'password123' };

  it('accepts a signup without a name', async () => {
    const { dto, fields } = await validateSignUp(base);
    expect(fields).toEqual([]);
    expect(dto.full_name).toBeUndefined();
  });

  it.each(['', '   '])('treats a blank name (%p) as no name', async (name) => {
    const { dto, fields } = await validateSignUp({ ...base, full_name: name });
    expect(fields).toEqual([]);
    expect(dto.full_name).toBeUndefined();
  });

  it('keeps and trims a given name', async () => {
    const { dto, fields } = await validateSignUp({
      ...base,
      full_name: '  Sara Khan ',
    });
    expect(fields).toEqual([]);
    expect(dto.full_name).toBe('Sara Khan');
  });

  it('still validates a given name', async () => {
    expect((await validateSignUp({ ...base, full_name: 'A' })).fields).toEqual([
      'full_name',
    ]);
    expect((await validateSignUp({ ...base, full_name: 42 })).fields).toEqual([
      'full_name',
    ]);
    expect(
      (await validateSignUp({ ...base, full_name: 'x'.repeat(101) })).fields,
    ).toEqual(['full_name']);
  });
});
