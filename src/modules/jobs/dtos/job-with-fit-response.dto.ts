import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { JobApplicationResponseDto } from '../../job-application/dtos/job-application-response.dto';
import { FitUnavailableReason } from '../enums/fit-unavailable-reason.enum';
import type { JobRelevanceResult } from '../../job-relevance/interfaces/job-relevance.interface';

/** Response of `POST /jobs` and `POST /jobs/:id/fit`. */
export class JobWithFitResponseDto {
  @ApiProperty({ type: JobApplicationResponseDto })
  job: JobApplicationResponseDto;

  @ApiPropertyOptional({
    description: 'Fit result; null when the check could not run',
    nullable: true,
  })
  fit: JobRelevanceResult | null;

  @ApiPropertyOptional({ enum: FitUnavailableReason })
  fitUnavailableReason?: FitUnavailableReason;

  @ApiProperty({ description: 'True when this request used a fit check' })
  fitCheckUsed: boolean;

  @ApiPropertyOptional({
    description: 'Fit checks left this month; null when unknown',
    nullable: true,
  })
  fitChecksRemaining: number | null;
}
