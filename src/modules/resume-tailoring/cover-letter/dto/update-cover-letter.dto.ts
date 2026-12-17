import { ApiPropertyOptional } from '@nestjs/swagger';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  MaxLength,
  Min,
} from 'class-validator';
import {
  COVER_LETTER_EDIT_LIMITS,
  COVER_LETTER_FIRST_VERSION,
} from '../constants/cover-letter.constants';

const { paragraphMaxLength, shortFieldMaxLength } = COVER_LETTER_EDIT_LIMITS;

/**
 * PATCH /resume-tailoring/cover-letter/:generationId. Send the letter's
 * parts to change (usually all of them); `body` replaces the whole list.
 * Sending the original text back undoes an edit.
 */
export class UpdateCoverLetterDto {
  @ApiPropertyOptional({
    description:
      'The letter version you edited (from GET). Or send it as an If-Match header.',
    minimum: COVER_LETTER_FIRST_VERSION,
  })
  @IsOptional()
  @IsInt()
  @Min(COVER_LETTER_FIRST_VERSION)
  version?: number;

  @ApiPropertyOptional({ maxLength: shortFieldMaxLength })
  @IsOptional()
  @IsString()
  @MaxLength(shortFieldMaxLength)
  greeting?: string;

  @ApiPropertyOptional({ maxLength: paragraphMaxLength })
  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @MaxLength(paragraphMaxLength)
  opening?: string;

  @ApiPropertyOptional({
    type: [String],
    minItems: COVER_LETTER_EDIT_LIMITS.bodyMinParagraphs,
    maxItems: COVER_LETTER_EDIT_LIMITS.bodyMaxParagraphs,
  })
  @IsOptional()
  @IsArray()
  @ArrayMinSize(COVER_LETTER_EDIT_LIMITS.bodyMinParagraphs)
  @ArrayMaxSize(COVER_LETTER_EDIT_LIMITS.bodyMaxParagraphs)
  @IsString({ each: true })
  @IsNotEmpty({ each: true })
  @MaxLength(paragraphMaxLength, { each: true })
  body?: string[];

  @ApiPropertyOptional({ maxLength: paragraphMaxLength })
  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @MaxLength(paragraphMaxLength)
  closing?: string;

  @ApiPropertyOptional({ maxLength: shortFieldMaxLength })
  @IsOptional()
  @IsString()
  @MaxLength(shortFieldMaxLength)
  signoff?: string;

  @ApiPropertyOptional({ maxLength: shortFieldMaxLength })
  @IsOptional()
  @IsString()
  @MaxLength(shortFieldMaxLength)
  candidateName?: string;
}
