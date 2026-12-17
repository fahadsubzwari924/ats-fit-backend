import {
  IsEmail,
  IsString,
  IsNotEmpty,
  IsOptional,
  MinLength,
} from 'class-validator';
import { Transform } from 'class-transformer';
import { normalizeEmailInput } from '../../../shared/utils/email-normalize.util';
import { blankToUndefined } from '../../../shared/utils/transformers';

export class SignUpDto {
  @IsNotEmpty({ message: 'Please enter your email address.' })
  @IsEmail({}, { message: 'Please enter a valid email address.' })
  @Transform(({ value }: { value: unknown }) => normalizeEmailInput(value))
  email: string;

  /** Optional: signup asks only for email and password. Blank counts as no name. */
  @IsOptional()
  @Transform(({ value }: { value: unknown }) => blankToUndefined(value))
  @IsString({ message: 'Full name must be text.' })
  @MinLength(2, { message: 'Full name must be at least 2 characters.' })
  full_name?: string;

  @IsNotEmpty({ message: 'Please enter a password.' })
  @IsString({ message: 'Password must be text.' })
  @MinLength(8, { message: 'Password must be at least 8 characters long.' })
  password: string;
}
