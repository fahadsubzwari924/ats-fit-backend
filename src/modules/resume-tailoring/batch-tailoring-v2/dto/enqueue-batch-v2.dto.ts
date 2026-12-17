import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  MinLength,
  ValidateNested,
} from 'class-validator';
import { Type } from 'class-transformer';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { BATCH_V2_MAX_JOBS } from '../constants/batch-tailoring-v2.constants';
import { JOB_INPUT_LIMITS as LIMITS } from '../../../../shared/constants/job-input-limits.constants';

export class EnqueueBatchV2JobDto {
  @ApiProperty({
    minLength: LIMITS.POSITION_MIN_LENGTH,
    maxLength: LIMITS.POSITION_MAX_LENGTH,
  })
  @IsString()
  @MinLength(LIMITS.POSITION_MIN_LENGTH)
  @MaxLength(LIMITS.POSITION_MAX_LENGTH)
  jobPosition: string;

  @ApiProperty({
    minLength: LIMITS.COMPANY_NAME_MIN_LENGTH,
    maxLength: LIMITS.COMPANY_NAME_MAX_LENGTH,
  })
  @IsString()
  @MinLength(LIMITS.COMPANY_NAME_MIN_LENGTH)
  @MaxLength(LIMITS.COMPANY_NAME_MAX_LENGTH)
  companyName: string;

  @ApiProperty({
    minLength: LIMITS.DESCRIPTION_MIN_LENGTH,
    maxLength: LIMITS.DESCRIPTION_MAX_LENGTH,
  })
  @IsString()
  @MinLength(LIMITS.DESCRIPTION_MIN_LENGTH)
  @MaxLength(LIMITS.DESCRIPTION_MAX_LENGTH)
  jobDescription: string;

  @ApiPropertyOptional({
    description:
      'Job (job application) this resume is for. The resume attaches to that job instead of creating a new one. 404 if it is not yours.',
  })
  @IsOptional()
  @IsUUID()
  jobApplicationId?: string;
}

export class EnqueueBatchV2Dto {
  @ApiProperty({ type: [EnqueueBatchV2JobDto], maxItems: BATCH_V2_MAX_JOBS })
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(BATCH_V2_MAX_JOBS)
  @ValidateNested({ each: true })
  @Type(() => EnqueueBatchV2JobDto)
  jobs: EnqueueBatchV2JobDto[];

  @ApiProperty()
  @IsUUID()
  templateId: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  resumeId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  acknowledgeLowFit?: boolean;
}

export class EnqueueBatchV2ResponseDto {
  @ApiProperty()
  batchId: string;

  @ApiProperty()
  totalJobs: number;
}
