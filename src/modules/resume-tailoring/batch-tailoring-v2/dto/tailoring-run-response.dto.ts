import { ApiProperty } from '@nestjs/swagger';

export class TailoringRunJobRefDto {
  @ApiProperty({ format: 'uuid', description: 'Run job id' })
  id: string;

  @ApiProperty({ format: 'uuid', nullable: true })
  jobApplicationId: string | null;
}

/** `202` body of `POST /resume-tailoring/runs`. */
export class TailoringRunCreatedDto {
  @ApiProperty({ format: 'uuid' })
  runId: string;

  @ApiProperty({ type: [TailoringRunJobRefDto] })
  jobs: TailoringRunJobRefDto[];
}

/** `GET /resume-tailoring/runs` (the jobs tray). */
export class TailoringRunTrayListDto {
  @ApiProperty({
    description:
      "Newest first. `kind: 'tailoring'` items are run snapshots (jobs with stage, step, steps, startedAt, completedAt, durationMs, jobApplicationId, generationId); `kind: 'resume_read'` items are resume reads (stage, step, steps, status); `kind: 'cover_letter'` items are cover letters being written (generationId, jobApplicationId, jobPosition, companyName, startedAt; status always processing).",
    type: 'array',
    items: { type: 'object' },
  })
  items: object[];

  @ApiProperty({ description: 'Items still queued or running' })
  activeCount: number;
}
