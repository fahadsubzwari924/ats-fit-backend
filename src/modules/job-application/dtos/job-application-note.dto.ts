import { ApiProperty } from '@nestjs/swagger';
import { IsString, MaxLength, MinLength } from 'class-validator';
import { TrimString } from '../../../shared/utils/transformers';
import {
  NOTE_BODY_MAX_LENGTH,
  NOTE_BODY_MIN_LENGTH,
} from '../constants/application-tracker.constants';

/** Body of `POST` and `PUT /job-applications/:id/notes[/:noteId]`. */
export class JobApplicationNoteBodyDto {
  @ApiProperty({
    minLength: NOTE_BODY_MIN_LENGTH,
    maxLength: NOTE_BODY_MAX_LENGTH,
    description: 'Note text (trimmed)',
  })
  @IsString()
  @TrimString()
  @MinLength(NOTE_BODY_MIN_LENGTH, { message: 'A note cannot be empty' })
  @MaxLength(NOTE_BODY_MAX_LENGTH, {
    message: `A note can be at most ${NOTE_BODY_MAX_LENGTH} characters`,
  })
  body: string;
}

export class JobApplicationNoteResponseDto {
  @ApiProperty({ format: 'uuid' })
  id: string;

  @ApiProperty({ format: 'uuid' })
  jobApplicationId: string;

  @ApiProperty()
  body: string;

  @ApiProperty()
  createdAt: Date;

  @ApiProperty()
  updatedAt: Date;
}

export class JobApplicationNoteListResponseDto {
  @ApiProperty({
    type: [JobApplicationNoteResponseDto],
    description: 'Newest first',
  })
  items: JobApplicationNoteResponseDto[];

  @ApiProperty()
  total: number;
}
