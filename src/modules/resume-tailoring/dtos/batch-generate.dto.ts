import {
  IsArray,
  IsBoolean,
  IsOptional,
  IsString,
  MinLength,
  MaxLength,
  ArrayMinSize,
  ArrayMaxSize,
  ValidateNested,
} from 'class-validator';
import { Type } from 'class-transformer';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { BULK_TAILORING_MAX_RESUMES } from '../../../shared/constants/resume-tailoring.constants';
import { MatchScoreBlock } from '../interfaces/match-score-block.interface';
import type { BatchJobError } from '../interfaces/batch-job-error.interface';

export class BatchJobItemDto {
  @ApiProperty({ example: 'Senior Frontend Engineer' })
  @IsString()
  @MinLength(2)
  @MaxLength(100)
  jobPosition: string;

  @ApiProperty({ example: 'Google' })
  @IsString()
  @MinLength(2)
  @MaxLength(100)
  companyName: string;

  @ApiProperty({ example: 'We are looking for a Senior Frontend Engineer...' })
  @IsString()
  @MinLength(20)
  jobDescription: string;
}

export class BatchGenerateDto {
  @ApiProperty({
    type: [BatchJobItemDto],
    minItems: 2,
    maxItems: BULK_TAILORING_MAX_RESUMES,
  })
  @IsArray()
  @ValidateNested({ each: true })
  @ArrayMinSize(2)
  @ArrayMaxSize(BULK_TAILORING_MAX_RESUMES)
  @Type(() => BatchJobItemDto)
  jobs: BatchJobItemDto[];

  @ApiProperty({ example: 'template-uuid' })
  @IsString()
  templateId: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  resumeId?: string;

  @IsOptional()
  @IsBoolean()
  acknowledgeLowFit?: boolean;
}

export interface BatchJobResult {
  jobPosition: string;
  companyName: string;
  jobDescription: string;
  status: 'success' | 'failed';
  resumeGenerationId?: string;
  pdfContent?: string;
  filename?: string;
  optimizationConfidence?: number;
  keywordsAdded?: number;
  sectionsChanged?: number;
  /** Rewritten bullets, from the generation's list of changes. */
  bulletsChanged?: number;
  /**
   * Canonical MatchScoreBlock — the single source of truth FE renders from.
   * `null` when scores are unavailable (e.g. failed jobs, legacy records
   * with null `match_score_*` columns).
   */
  matchScore?: MatchScoreBlock | null;
  /** @deprecated use `matchScore.before`; removed after FE migration lands */
  matchScoreBefore?: number;
  /** @deprecated use `matchScore.after`; removed after FE migration lands */
  matchScoreAfter?: number;
  /**
   * Typed failure envelope on failed jobs. The FE renders `userMessage` as
   * the body copy and uses `retryable` to decide whether to show the
   * per-job retry button. Legacy plain-string `error_message` rows from
   * pre-envelope deployments are synthesized into `{ category: 'UNKNOWN',
   * retryable: true, ... }` by the service-layer mapper at read time.
   */
  error?: BatchJobError;
}

export interface BatchGenerateResponse {
  batchId: string;
  results: BatchJobResult[];
  summary: {
    total: number;
    succeeded: number;
    failed: number;
    totalProcessingTimeMs: number;
  };
}
