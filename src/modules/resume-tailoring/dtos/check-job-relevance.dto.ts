import {
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  MinLength,
} from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { JOB_INPUT_LIMITS as LIMITS } from '../../../shared/constants/job-input-limits.constants';

/**
 * Request body for the lightweight `POST /resume-tailoring/relevance` endpoint.
 *
 * Subset of `GenerateTailoredResumeDto` with the same job + company + JD
 * fields, but no `templateId` (template choice happens after the user has
 * reviewed fit, so it isn't available yet) and no `acknowledgeLowFit`
 * (relevance check never blocks — it just reports).
 */
export class CheckJobRelevanceDto {
  @ApiProperty({
    minLength: LIMITS.POSITION_MIN_LENGTH,
    maxLength: LIMITS.POSITION_MAX_LENGTH,
  })
  @IsString()
  @IsNotEmpty()
  @MinLength(LIMITS.POSITION_MIN_LENGTH)
  @MaxLength(LIMITS.POSITION_MAX_LENGTH)
  @Transform(
    ({ value }) => (typeof value === 'string' ? value.trim() : value) as string,
  )
  jobPosition: string;

  @ApiProperty({
    minLength: LIMITS.DESCRIPTION_MIN_LENGTH,
    maxLength: LIMITS.DESCRIPTION_MAX_LENGTH,
  })
  @IsString()
  @IsNotEmpty()
  @MinLength(LIMITS.DESCRIPTION_MIN_LENGTH)
  @MaxLength(LIMITS.DESCRIPTION_MAX_LENGTH)
  @Transform(
    ({ value }) => (typeof value === 'string' ? value.trim() : value) as string,
  )
  jobDescription: string;

  @ApiProperty({
    minLength: LIMITS.COMPANY_NAME_MIN_LENGTH,
    maxLength: LIMITS.COMPANY_NAME_MAX_LENGTH,
  })
  @IsString()
  @IsNotEmpty()
  @MinLength(LIMITS.COMPANY_NAME_MIN_LENGTH)
  @MaxLength(LIMITS.COMPANY_NAME_MAX_LENGTH)
  @Transform(
    ({ value }) => (typeof value === 'string' ? value.trim() : value) as string,
  )
  companyName: string;

  @ApiPropertyOptional({
    description:
      'Optional resume ID. If omitted, latest active resume is used.',
  })
  @IsOptional()
  @IsUUID(4)
  resumeId?: string;
}
