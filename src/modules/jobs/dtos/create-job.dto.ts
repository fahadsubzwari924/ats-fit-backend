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

/**
 * Body for `POST /jobs`. Length limits match `CheckJobRelevanceDto` so a job
 * that saves can always be fit-checked.
 */
export class CreateJobDto {
  @ApiProperty({ minLength: 50, maxLength: 15000 })
  @IsString()
  @IsNotEmpty()
  @MinLength(50)
  @MaxLength(15000)
  @Transform(trimString)
  jobDescription: string;

  @ApiProperty({ minLength: 2, maxLength: 100 })
  @IsString()
  @IsNotEmpty()
  @MinLength(2)
  @MaxLength(100)
  @Transform(trimString)
  jobPosition: string;

  @ApiProperty({ minLength: 2, maxLength: 100 })
  @IsString()
  @IsNotEmpty()
  @MinLength(2)
  @MaxLength(100)
  @Transform(trimString)
  companyName: string;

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
