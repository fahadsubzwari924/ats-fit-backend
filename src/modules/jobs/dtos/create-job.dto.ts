import {
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUrl,
  MaxLength,
  MinLength,
} from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { JOB_INPUT_LIMITS as LIMITS } from '../../../shared/constants/job-input-limits.constants';

const trimString = ({ value }: { value: unknown }): unknown =>
  typeof value === 'string' ? value.trim() : value;

/** A blank optional field counts as not given. */
const trimToUndefined = ({ value }: { value: unknown }): unknown => {
  const trimmed = trimString({ value });
  return trimmed === '' || trimmed === null ? undefined : trimmed;
};

/**
 * Body for `POST /jobs`. Length limits are the shared `JOB_INPUT_LIMITS` (J8),
 * so a job that saves can always be fit-checked and tailored. Position and company are optional:
 * when left empty they are read from the job description by the fit check.
 */
export class CreateJobDto {
  @ApiProperty({
    minLength: LIMITS.DESCRIPTION_MIN_LENGTH,
    maxLength: LIMITS.DESCRIPTION_MAX_LENGTH,
  })
  @IsString()
  @IsNotEmpty()
  @MinLength(LIMITS.DESCRIPTION_MIN_LENGTH)
  @MaxLength(LIMITS.DESCRIPTION_MAX_LENGTH)
  @Transform(trimString)
  jobDescription: string;

  @ApiPropertyOptional({
    minLength: LIMITS.POSITION_MIN_LENGTH,
    maxLength: LIMITS.POSITION_MAX_LENGTH,
    description:
      'Leave empty to fill it from the job description (fit check). A value given here is never overwritten.',
  })
  @IsOptional()
  @IsString()
  @MinLength(LIMITS.POSITION_MIN_LENGTH)
  @MaxLength(LIMITS.POSITION_MAX_LENGTH)
  @Transform(trimToUndefined)
  jobPosition?: string;

  @ApiPropertyOptional({
    minLength: LIMITS.COMPANY_NAME_MIN_LENGTH,
    maxLength: LIMITS.COMPANY_NAME_MAX_LENGTH,
    description:
      'Leave empty to fill it from the job description (fit check). A value given here is never overwritten.',
  })
  @IsOptional()
  @IsString()
  @MinLength(LIMITS.COMPANY_NAME_MIN_LENGTH)
  @MaxLength(LIMITS.COMPANY_NAME_MAX_LENGTH)
  @Transform(trimToUndefined)
  companyName?: string;

  @ApiPropertyOptional({
    maxLength: 500,
    example: 'https://jobs.example.com/1',
  })
  @IsOptional()
  @IsUrl()
  @MaxLength(500)
  @Transform(trimString)
  jobUrl?: string;
}
