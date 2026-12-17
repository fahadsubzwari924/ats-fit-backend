import {
  IsEnum,
  IsOptional,
  IsString,
  IsDateString,
  MaxLength,
  IsInt,
  Min,
  IsEmail,
  ValidateIf,
} from 'class-validator';
import { ApiPropertyOptional } from '@nestjs/swagger';
import { InterviewStage } from '../enums/interview-stage.enum';
import { InterviewFormat } from '../enums/interview-format.enum';
import { InterviewOutcome } from '../enums/interview-outcome.enum';

export class CreateJobApplicationInterviewDto {
  @IsEnum(InterviewStage)
  stage: InterviewStage;

  @IsOptional()
  @IsEnum(InterviewFormat)
  format?: InterviewFormat;

  @IsOptional()
  @IsEnum(InterviewOutcome)
  outcome?: InterviewOutcome;

  @IsOptional()
  @IsDateString()
  scheduled_at?: string;

  @IsOptional()
  @IsDateString()
  completed_at?: string;

  @ApiPropertyOptional({
    description:
      'When Home reminds you (ISO 8601). null = no reminder. Omitted: the day before the interview at 09:00 UTC (kept when the date does not change).',
    nullable: true,
  })
  @ValidateIf((_dto, value) => value !== null && value !== undefined)
  @IsDateString()
  reminder_at?: string | null;

  @IsOptional()
  @IsInt()
  @Min(0)
  duration_minutes?: number;

  @IsOptional()
  @IsString()
  @MaxLength(200)
  interviewer_name?: string;

  @IsOptional()
  @IsString()
  @IsEmail()
  interviewer_email?: string;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  location_or_link?: string;

  @IsOptional()
  @IsString()
  @MaxLength(5000)
  notes?: string;
}

export class UpdateJobApplicationInterviewDto {
  @IsOptional()
  @IsEnum(InterviewStage)
  stage?: InterviewStage;

  @IsOptional()
  @IsEnum(InterviewFormat)
  format?: InterviewFormat;

  @IsOptional()
  @IsEnum(InterviewOutcome)
  outcome?: InterviewOutcome;

  @IsOptional()
  @IsDateString()
  scheduled_at?: string;

  @IsOptional()
  @IsDateString()
  completed_at?: string;

  @ApiPropertyOptional({
    description:
      'When Home reminds you (ISO 8601). null = no reminder. Omitted: the day before the interview at 09:00 UTC (kept when the date does not change).',
    nullable: true,
  })
  @ValidateIf((_dto, value) => value !== null && value !== undefined)
  @IsDateString()
  reminder_at?: string | null;

  @IsOptional()
  @IsInt()
  @Min(0)
  duration_minutes?: number;

  @IsOptional()
  @IsString()
  @MaxLength(200)
  interviewer_name?: string;

  @IsOptional()
  @IsString()
  @IsEmail()
  interviewer_email?: string;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  location_or_link?: string;

  @IsOptional()
  @IsString()
  @MaxLength(5000)
  notes?: string;
}
