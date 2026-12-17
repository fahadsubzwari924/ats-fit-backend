import { IsUUID } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

/**
 * POST /resume-tailoring/cover-letter. A letter is written only for one of
 * the user's tailored resumes (L4: the standalone job-description mode was
 * removed; the design asks to tailor first).
 */
export class GenerateCoverLetterDto {
  @ApiProperty({ description: 'The tailored resume (generation) to write for' })
  @IsUUID()
  resumeGenerationId: string;
}
