import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { SignUpDto } from './sign-up.dto';
import { SignInDto } from './sign-in.dto';
import { ForgotPasswordDto } from './forgot-password.dto';

describe('auth DTO email normalization', () => {
  const password = 'password123';

  it.each([
    ['SignUpDto', SignUpDto, { full_name: 'Alex', password }],
    ['SignInDto', SignInDto, { password }],
    ['ForgotPasswordDto', ForgotPasswordDto, {}],
  ] as const)(
    '%s trims and lower-cases the email',
    async (_name, Dto, rest) => {
      const dto = plainToInstance(Dto, { ...rest, email: '  Alex@X.com ' });

      expect(dto.email).toBe('alex@x.com');
      expect(await validate(dto)).toEqual([]);
    },
  );

  it('still rejects a non-string email', async () => {
    const dto = plainToInstance(SignInDto, { email: 42, password });

    expect(await validate(dto)).not.toEqual([]);
  });
});
