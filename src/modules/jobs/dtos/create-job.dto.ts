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

const trimString = ({ value }: { value: unknown }): unknown =>
  typeof value === 'string' ? value.trim() : value;

/** A blank optional field counts as not given. */
const trimToUndefined = ({ value }: { value: unknown }): unknown => {
  const trimmed = trimString({ value });
  return trimmed === '' || trimmed === null ? undefined : trimmed;
};

/**
 * Body for `POST /jobs`. Length limits match `CheckJobRelevanceDto` so a job
 * that saves can always be fit-checked. Position and company are optional:
 * when left empty they are read from the job description by the fit check.
 */
export class CreateJobDto {
  @ApiProperty({ minLength: 50, maxLength: 15000 })
  @IsString()
  @IsNotEmpty()
  @MinLength(50)
  @MaxLength(15000)
  @Transform(trimString)
  jobDescription: string;

  @ApiPropertyOptional({
    minLength: 2,
    maxLength: 100,
    description:
      'Leave empty to fill it from the job description (fit check). A value given here is never overwritten.',
  })
  @IsOptional()
  @IsString()
  @MinLength(2)
  @MaxLength(100)
  @Transform(trimToUndefined)
  jobPosition?: string;

  @ApiPropertyOptional({
    minLength: 2,
    maxLength: 100,
    description:
      'Leave empty to fill it from the job description (fit check). A value given here is never overwritten.',
  })
  @IsOptional()
  @IsString()
  @MinLength(2)
  @MaxLength(100)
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
