import { ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsBoolean, IsOptional, Matches } from 'class-validator';
import {
  TAILORING_RUN_TRAY_DEFAULT_SINCE,
  TAILORING_RUN_TRAY_SINCE_PATTERN,
} from '../constants/tailoring-runs.constants';

const toBoolean = ({ value }: { value: unknown }): unknown => {
  if (value === 'true') return true;
  if (value === 'false') return false;
  return value;
};

/** Query of `GET /resume-tailoring/runs` (the jobs tray). */
export class TailoringRunListQueryDto {
  @ApiPropertyOptional({
    description: 'Only work still queued or running',
    default: false,
  })
  @IsOptional()
  @Transform(toBoolean)
  @IsBoolean()
  active?: boolean;

  @ApiPropertyOptional({
    description: 'How far back to look: `<n>m`, `<n>h` or `<n>d`, up to 7d',
    default: TAILORING_RUN_TRAY_DEFAULT_SINCE,
    example: '24h',
  })
  @IsOptional()
  @Matches(TAILORING_RUN_TRAY_SINCE_PATTERN, {
    message: 'since must look like 30m, 24h or 7d',
  })
  since?: string;
}
