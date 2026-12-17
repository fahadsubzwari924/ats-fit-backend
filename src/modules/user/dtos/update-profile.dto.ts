import { IsNotEmpty, IsString, MaxLength, MinLength } from 'class-validator';
import { Transform } from 'class-transformer';
import { ApiProperty } from '@nestjs/swagger';
import {
  ACCOUNT_NAME_MAX_LENGTH,
  ACCOUNT_NAME_MIN_LENGTH,
} from '../../../shared/constants/account-name.constants';

/** PATCH /users/me: only the account name can change (TODO 9). */
export class UpdateProfileDto {
  @ApiProperty({ example: 'Sara Khan', minLength: 2, maxLength: 100 })
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() : value,
  )
  @IsNotEmpty({ message: 'Please enter your full name.' })
  @IsString({ message: 'Full name must be text.' })
  @MinLength(ACCOUNT_NAME_MIN_LENGTH, {
    message: 'Full name must be at least 2 characters.',
  })
  @MaxLength(ACCOUNT_NAME_MAX_LENGTH, {
    message: 'Full name must be at most 100 characters.',
  })
  full_name: string;
}
