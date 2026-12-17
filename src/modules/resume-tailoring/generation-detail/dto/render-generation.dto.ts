import { ApiProperty } from '@nestjs/swagger';
import { IsUUID } from 'class-validator';

export class RenderGenerationDto {
  @ApiProperty({ description: 'Template to render the stored resume with' })
  @IsUUID()
  templateId: string;
}
