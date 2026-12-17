import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsDateString, IsEnum, IsOptional, ValidateIf } from 'class-validator';
import { ApplicationStatus } from '../../../database/entities/job-application.entity';

/** `PATCH /job-applications/:id/status` ("Mark as Applied" popover, T1). */
export class ChangeJobApplicationStatusDto {
  @ApiProperty({ enum: ApplicationStatus })
  @IsEnum(ApplicationStatus)
  status: ApplicationStatus;

  @ApiPropertyOptional({
    description:
      'When it happened (ISO 8601). Used as applied_at and as the history entry effective_at. Moving to applied without it defaults to now (an existing applied date is kept).',
    example: '2026-11-27T09:00:00.000Z',
  })
  @IsOptional()
  @IsDateString({}, { message: 'applied_at must be a valid ISO date' })
  applied_at?: string;

  @ApiPropertyOptional({
    description:
      'Follow-up reminder date (ISO 8601). null clears it; omit to keep the stored one.',
    nullable: true,
  })
  @ValidateIf((_dto, value) => value !== null && value !== undefined)
  @IsDateString({}, { message: 'follow_up_date must be a valid ISO date' })
  follow_up_date?: string | null;
}
