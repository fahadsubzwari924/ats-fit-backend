import { ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  IsArray,
  IsBoolean,
  IsEnum,
  IsInt,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import { ApplicationStatus } from '../../../database/entities/job-application.entity';
import { JobStage } from '../enums/job-stage.enum';
import { JobListSort, JobListSortOrder } from '../enums/job-list-sort.enum';
import {
  JOB_LIST_DEFAULT_LIMIT,
  JOB_LIST_MAX_LIMIT,
  JOB_LIST_SEARCH_MAX_LENGTH,
} from '../constants/job-list.constants';

/** `a,b` or repeated `?x=a&x=b` → `['a', 'b']`. */
function toList({ value }: { value: unknown }): unknown {
  if (value === undefined || value === null || value === '') return undefined;
  const parts: unknown[] = Array.isArray(value) ? value : [value];
  if (!parts.every((part) => typeof part === 'string')) return value;
  return parts
    .flatMap((part) => part.split(','))
    .map((part) => part.trim())
    .filter(Boolean);
}

/** `'true'`/`'false'` → boolean; anything else is left for validation to reject. */
function toBoolean({ value }: { value: unknown }): unknown {
  if (value === 'true') return true;
  if (value === 'false') return false;
  return value;
}

export class JobListQueryDto {
  @ApiPropertyOptional({
    description: 'Case-insensitive search in position and company',
    maxLength: JOB_LIST_SEARCH_MAX_LENGTH,
  })
  @IsOptional()
  @IsString()
  @MaxLength(JOB_LIST_SEARCH_MAX_LENGTH)
  q?: string;

  @ApiPropertyOptional({
    description: 'One or more statuses (comma-separated)',
    enum: ApplicationStatus,
    isArray: true,
  })
  @Transform(toList)
  @IsOptional()
  @IsArray()
  @IsEnum(ApplicationStatus, { each: true })
  status?: ApplicationStatus[];

  @ApiPropertyOptional({
    description: 'One or more stages (comma-separated)',
    enum: JobStage,
    isArray: true,
  })
  @Transform(toList)
  @IsOptional()
  @IsArray()
  @IsEnum(JobStage, { each: true })
  stage?: JobStage[];

  @ApiPropertyOptional({
    description: 'Only jobs with (true) or without (false) a tailored resume',
  })
  @Transform(toBoolean)
  @IsOptional()
  @IsBoolean()
  tailored?: boolean;

  @ApiPropertyOptional({
    description: 'Only jobs that need (true) or do not need (false) the user',
  })
  @Transform(toBoolean)
  @IsOptional()
  @IsBoolean()
  needs_you?: boolean;

  @ApiPropertyOptional({ description: 'Include archived jobs', default: false })
  @Transform(toBoolean)
  @IsOptional()
  @IsBoolean()
  include_archived?: boolean;

  @ApiPropertyOptional({ enum: JobListSort, default: JobListSort.NEXT_STEP })
  @IsOptional()
  @IsEnum(JobListSort)
  sort?: JobListSort;

  @ApiPropertyOptional({
    enum: JobListSortOrder,
    description: 'Defaults to asc for next_step, desc otherwise',
  })
  @IsOptional()
  @IsEnum(JobListSortOrder)
  order?: JobListSortOrder;

  @ApiPropertyOptional({
    default: JOB_LIST_DEFAULT_LIMIT,
    minimum: 1,
    maximum: JOB_LIST_MAX_LIMIT,
  })
  @Type(() => Number)
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(JOB_LIST_MAX_LIMIT)
  limit?: number;

  @ApiPropertyOptional({ default: 0, minimum: 0 })
  @Type(() => Number)
  @IsOptional()
  @IsInt()
  @Min(0)
  offset?: number;
}
