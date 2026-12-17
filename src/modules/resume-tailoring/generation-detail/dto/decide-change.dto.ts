import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import {
  IsEnum,
  IsInt,
  IsNotEmpty,
  IsString,
  MaxLength,
  Min,
  ValidateIf,
} from 'class-validator';
import { CHANGE_DECISION } from '../constants/change-decision.constants';
import { ChangeDecisionStatus } from '../enums/change-decision-status.enum';

const trimmed = ({ value }: { value: unknown }): unknown =>
  typeof value === 'string' ? value.trim() : value;

/** PATCH /resume-tailoring/generations/:id/changes/:changeId (J6). */
export class DecideChangeDto {
  @ApiProperty({ enum: ChangeDecisionStatus })
  @IsEnum(ChangeDecisionStatus)
  status: ChangeDecisionStatus;

  @ApiPropertyOptional({
    description: 'Your text; required when status is `edited`.',
    maxLength: CHANGE_DECISION.EDIT_MAX_LENGTH,
  })
  @ValidateIf(
    (dto: DecideChangeDto) =>
      dto.status === ChangeDecisionStatus.EDITED ||
      dto.editedText !== undefined,
  )
  @Transform(trimmed)
  @IsString()
  @IsNotEmpty()
  @MaxLength(CHANGE_DECISION.EDIT_MAX_LENGTH)
  editedText?: string;

  @ApiProperty({
    description: '`decisions.version` from the detail you changed.',
    minimum: 0,
  })
  @IsInt()
  @Min(0)
  expectedVersion: number;
}
