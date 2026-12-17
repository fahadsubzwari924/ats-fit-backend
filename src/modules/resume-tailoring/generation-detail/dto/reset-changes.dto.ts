import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsInt, IsOptional, Min } from 'class-validator';

/** POST /resume-tailoring/generations/:id/changes/reset (J6). */
export class ResetChangesDto {
  @ApiPropertyOptional({
    description:
      '`decisions.version` from the detail; when sent, a newer save is a 409.',
    minimum: 0,
  })
  @IsOptional()
  @IsInt()
  @Min(0)
  expectedVersion?: number;
}
