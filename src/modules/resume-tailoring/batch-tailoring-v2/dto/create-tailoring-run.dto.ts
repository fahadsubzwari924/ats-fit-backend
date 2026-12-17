import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUrl,
  IsUUID,
  MaxLength,
  MinLength,
  ValidateIf,
  ValidateNested,
} from 'class-validator';
import { Transform, Type } from 'class-transformer';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { JOB_INPUT_LIMITS as LIMITS } from '../../../../shared/constants/job-input-limits.constants';
import { TAILORING_RUN_MAX_JOBS } from '../constants/tailoring-runs.constants';

const JOB_URL_MAX_LENGTH = 500;

const trimString = ({ value }: { value: unknown }): unknown =>
  typeof value === 'string' ? value.trim() : value;

const isInlineJob = (job: TailoringRunJobDto): boolean => !job.jobApplicationId;

/**
 * One job of a run: either a saved job (`jobApplicationId`) or a pasted job
 * (position, company, description), which is saved as a job first. When
 * `jobApplicationId` is given the other fields are ignored.
 */
export class TailoringRunJobDto {
  @ApiPropertyOptional({ format: 'uuid', description: 'A saved job (yours)' })
  @IsOptional()
  @IsUUID(4)
  jobApplicationId?: string;

  @ApiPropertyOptional({
    minLength: LIMITS.POSITION_MIN_LENGTH,
    maxLength: LIMITS.POSITION_MAX_LENGTH,
    description: 'Required without jobApplicationId',
  })
  @ValidateIf(isInlineJob)
  @IsString()
  @IsNotEmpty()
  @MinLength(LIMITS.POSITION_MIN_LENGTH)
  @MaxLength(LIMITS.POSITION_MAX_LENGTH)
  @Transform(trimString)
  jobPosition?: string;

  @ApiPropertyOptional({
    minLength: LIMITS.COMPANY_NAME_MIN_LENGTH,
    maxLength: LIMITS.COMPANY_NAME_MAX_LENGTH,
    description: 'Required without jobApplicationId',
  })
  @ValidateIf(isInlineJob)
  @IsString()
  @IsNotEmpty()
  @MinLength(LIMITS.COMPANY_NAME_MIN_LENGTH)
  @MaxLength(LIMITS.COMPANY_NAME_MAX_LENGTH)
  @Transform(trimString)
  companyName?: string;

  @ApiPropertyOptional({
    minLength: LIMITS.DESCRIPTION_MIN_LENGTH,
    maxLength: LIMITS.DESCRIPTION_MAX_LENGTH,
    description: 'Required without jobApplicationId',
  })
  @ValidateIf(isInlineJob)
  @IsString()
  @IsNotEmpty()
  @MinLength(LIMITS.DESCRIPTION_MIN_LENGTH)
  @MaxLength(LIMITS.DESCRIPTION_MAX_LENGTH)
  @Transform(trimString)
  jobDescription?: string;

  @ApiPropertyOptional({ maxLength: JOB_URL_MAX_LENGTH })
  @IsOptional()
  @IsUrl()
  @MaxLength(JOB_URL_MAX_LENGTH)
  @Transform(trimString)
  jobUrl?: string;
}

/** Body of `POST /resume-tailoring/runs`. 1 job on Free; 2–3 need Pro. */
export class CreateTailoringRunDto {
  @ApiProperty({
    type: [TailoringRunJobDto],
    minItems: 1,
    maxItems: TAILORING_RUN_MAX_JOBS,
  })
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(TAILORING_RUN_MAX_JOBS)
  @ValidateNested({ each: true })
  @Type(() => TailoringRunJobDto)
  jobs: TailoringRunJobDto[];

  @ApiProperty({ format: 'uuid' })
  @IsUUID(4)
  templateId: string;

  @ApiPropertyOptional({
    description:
      'Tailor even when a job is a low fit. Without it a low-fit job returns the warning (200) and nothing is queued.',
  })
  @IsOptional()
  @IsBoolean()
  acknowledgeLowFit?: boolean;
}
