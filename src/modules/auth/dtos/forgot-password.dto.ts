import { IsEmail, IsNotEmpty } from 'class-validator';
import { Transform } from 'class-transformer';
import { normalizeEmailInput } from '../../../shared/utils/email-normalize.util';

export class ForgotPasswordDto {
  @IsNotEmpty({ message: 'Email is required' })
  @IsEmail({}, { message: 'Invalid email format' })
  @Transform(({ value }: { value: unknown }) => normalizeEmailInput(value))
  email: string;
}
