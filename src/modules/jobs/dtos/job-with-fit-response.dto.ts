import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { JobApplicationResponseDto } from '../../job-application/dtos/job-application-response.dto';
import { FitUnavailableReason } from '../enums/fit-unavailable-reason.enum';
import type { JobRelevanceResult } from '../../job-relevance/interfaces/job-relevance.interface';

/** Which fields this request filled from the job description. */
export class JobDetailsFromDescriptionDto {
  @ApiProperty({ description: 'Position was filled: show "check it"' })
  jobPosition: boolean;

  @ApiProperty({ description: 'Company was filled: show "check it"' })
  companyName: boolean;
}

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

  @ApiProperty({ type: JobDetailsFromDescriptionDto })
  detailsFromDescription: JobDetailsFromDescriptionDto;

  @ApiProperty({
    description:
      'True while position or company is still empty: ask the user to type it and save with PUT /job-applications/:id',
  })
  detailsNeeded: boolean;
}
