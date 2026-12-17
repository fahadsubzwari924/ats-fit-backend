import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsDateString,
  IsOptional,
  IsString,
  MaxLength,
  MinLength,
} from 'class-validator';
import { TrimString } from '../../../shared/utils/transformers';
import {
  EVENT_NOTE_MAX_LENGTH,
  EVENT_TITLE_MAX_LENGTH,
} from '../constants/application-tracker.constants';
import { JobTimelineEventKind } from '../enums/job-timeline-event-kind.enum';
import type { IJobTimelineEventRefs } from '../interfaces/job-timeline.interface';

/** `POST /job-applications/:id/events` ("Add an update", Q14). */
export class CreateJobApplicationEventDto {
  @ApiProperty({
    maxLength: EVENT_TITLE_MAX_LENGTH,
    example: 'Recruiter called',
  })
  @IsString()
  @TrimString()
  @MinLength(1, { message: 'An update needs a title' })
  @MaxLength(EVENT_TITLE_MAX_LENGTH)
  title: string;

  @ApiProperty({ description: 'When it happened (ISO 8601)' })
  @IsDateString({}, { message: 'occurred_at must be a valid ISO date' })
  occurred_at: string;

  @ApiPropertyOptional({ maxLength: EVENT_NOTE_MAX_LENGTH })
  @IsOptional()
  @IsString()
  @TrimString()
  @MaxLength(EVENT_NOTE_MAX_LENGTH)
  note?: string;
}

export class JobTimelineEventResponseDto {
  @ApiProperty({ example: 'status:4f1c…' })
  id: string;

  @ApiProperty({ enum: JobTimelineEventKind })
  kind: JobTimelineEventKind;

  @ApiProperty()
  occurredAt: Date;

  @ApiProperty({ example: 'Tailored 75 → 94' })
  title: string;

  @ApiPropertyOptional()
  detail?: string;

  @ApiProperty({
    type: Object,
    description:
      'statusFrom, statusTo, recordedAt, interviewId, interviewStage, interviewOutcome, scheduledAt, generationId, matchScore, noteId, eventId (as relevant)',
  })
  refs: IJobTimelineEventRefs;
}

export class JobTimelineResponseDto {
  @ApiProperty({ format: 'uuid' })
  jobApplicationId: string;

  @ApiProperty({
    type: [JobTimelineEventResponseDto],
    description: 'Oldest first',
  })
  events: JobTimelineEventResponseDto[];
}
