import {
  ArrayMaxSize,
  ArrayMinSize,
  ArrayUnique,
  IsArray,
  IsBoolean,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  Validate,
  ValidateNested,
} from 'class-validator';
import { Type } from 'class-transformer';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { MAX_QUESTIONS_TOTAL } from '../../../shared/constants/resume-tailoring.constants';
import { SkipWithoutResponseConstraint } from '../validators/skip-without-response.validator';

const MAX_RESPONSE_LENGTH = 1000;

/** One answer of POST resume-tailoring/profile-questions/answers. */
export class ProfileAnswerItemDto {
  @ApiProperty({ example: '123e4567-e89b-12d3-a456-426614174000' })
  @IsUUID(4, { message: 'Question ID must be a valid UUID' })
  @IsNotEmpty()
  questionId: string;

  @ApiPropertyOptional({
    description:
      'Answer text. Empty or omitted clears the answer; null skips (same as skip: true).',
    example: 'From 4 minutes to 20 seconds',
    maxLength: MAX_RESPONSE_LENGTH,
    nullable: true,
  })
  @IsOptional()
  @IsString()
  @MaxLength(MAX_RESPONSE_LENGTH, {
    message: `Response cannot exceed ${MAX_RESPONSE_LENGTH} characters`,
  })
  response?: string | null;

  @ApiPropertyOptional({
    description:
      'Skip the question: not an answer, stays on the to-do list, never used for rewriting.',
  })
  @IsOptional()
  @IsBoolean()
  @Validate(SkipWithoutResponseConstraint)
  skip?: boolean;
}

/** Saves several answers at once (O6), in one transaction. */
export class SaveProfileAnswersDto {
  @ApiProperty({ type: [ProfileAnswerItemDto] })
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(MAX_QUESTIONS_TOTAL)
  @ArrayUnique((answer: ProfileAnswerItemDto) => answer?.questionId, {
    message: 'Each question can appear only once',
  })
  @ValidateNested({ each: true })
  @Type(() => ProfileAnswerItemDto)
  answers: ProfileAnswerItemDto[];

  @ApiPropertyOptional({
    description:
      'The user is done: queue the rewrite of answered lines (same as POST complete). Without it, the rewrite is queued only once every question is answered.',
  })
  @IsOptional()
  @IsBoolean()
  complete?: boolean;
}
