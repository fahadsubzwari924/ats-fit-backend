import {
  IsString,
  IsNotEmpty,
  IsOptional,
  MaxLength,
  MinLength,
  IsUUID,
  IsBoolean,
} from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import {
  JOB_DESCRIPTION_LIMIT_MESSAGES,
  JOB_INPUT_LIMITS,
} from '../../../shared/constants/job-input-limits.constants';

export class GenerateTailoredResumeDto {
  @ApiProperty({
    description: 'Job position title/name',
    example: 'Senior Full Stack Developer',
    minLength: JOB_INPUT_LIMITS.POSITION_MIN_LENGTH,
    maxLength: JOB_INPUT_LIMITS.POSITION_MAX_LENGTH,
  })
  @IsString()
  @IsNotEmpty()
  @MinLength(JOB_INPUT_LIMITS.POSITION_MIN_LENGTH, {
    message: `Job position must be at least ${JOB_INPUT_LIMITS.POSITION_MIN_LENGTH} characters long`,
  })
  @MaxLength(JOB_INPUT_LIMITS.POSITION_MAX_LENGTH, {
    message: `Job position cannot exceed ${JOB_INPUT_LIMITS.POSITION_MAX_LENGTH} characters`,
  })
  @Transform(
    ({ value }) => (typeof value === 'string' ? value.trim() : value) as string,
  )
  jobPosition: string;

  @ApiProperty({
    description:
      'Complete job description with requirements and responsibilities',
    example:
      'We are looking for a Senior Full Stack Developer with 5+ years experience...',
    minLength: JOB_INPUT_LIMITS.DESCRIPTION_MIN_LENGTH,
    maxLength: JOB_INPUT_LIMITS.DESCRIPTION_MAX_LENGTH,
  })
  @IsString()
  @IsNotEmpty()
  @MinLength(JOB_INPUT_LIMITS.DESCRIPTION_MIN_LENGTH, {
    message: JOB_DESCRIPTION_LIMIT_MESSAGES.TOO_SHORT,
  })
  @MaxLength(JOB_INPUT_LIMITS.DESCRIPTION_MAX_LENGTH, {
    message: JOB_DESCRIPTION_LIMIT_MESSAGES.TOO_LONG,
  })
  @Transform(
    ({ value }) => (typeof value === 'string' ? value.trim() : value) as string,
  )
  jobDescription: string;

  @ApiProperty({
    description: 'Company name',
    example: 'Google Inc.',
    minLength: JOB_INPUT_LIMITS.COMPANY_NAME_MIN_LENGTH,
    maxLength: JOB_INPUT_LIMITS.COMPANY_NAME_MAX_LENGTH,
  })
  @IsString()
  @IsNotEmpty()
  @MinLength(JOB_INPUT_LIMITS.COMPANY_NAME_MIN_LENGTH, {
    message: `Company name must be at least ${JOB_INPUT_LIMITS.COMPANY_NAME_MIN_LENGTH} characters long`,
  })
  @MaxLength(JOB_INPUT_LIMITS.COMPANY_NAME_MAX_LENGTH, {
    message: `Company name cannot exceed ${JOB_INPUT_LIMITS.COMPANY_NAME_MAX_LENGTH} characters`,
  })
  @Transform(
    ({ value }) => (typeof value === 'string' ? value.trim() : value) as string,
  )
  companyName: string;

  @ApiProperty({
    description: 'ID of the pre-defined resume template',
    example: '123e4567-e89b-12d3-a456-426614174000',
  })
  @IsUUID(4, { message: 'Template ID must be a valid UUID' })
  @IsNotEmpty()
  templateId: string;

  @ApiPropertyOptional({
    description:
      'Optional resume ID for registered users. If not provided, latest resume will be used for registered users',
    example: '123e4567-e89b-12d3-a456-426614174001',
  })
  @IsOptional()
  @IsUUID(4, { message: 'Resume ID must be a valid UUID' })
  resumeId?: string;

  @IsOptional()
  @Transform(({ value }) => value === 'true' || value === true)
  @IsBoolean()
  acknowledgeLowFit?: boolean;

  @ApiPropertyOptional({
    description:
      'Job (job application) to tailor for. The new resume attaches to that job instead of creating a new one. 404 if it is not yours.',
    example: '123e4567-e89b-12d3-a456-426614174002',
  })
  @IsOptional()
  @IsUUID(4, { message: 'Job application ID must be a valid UUID' })
  jobApplicationId?: string;
}
