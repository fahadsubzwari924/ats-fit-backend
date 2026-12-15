import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { ExtractedResumeContent } from '../../../database/entities/extracted-resume-content.entity';
import { QueueMessageStatus } from '../../../shared/enums/queue-message.enum';

/**
 * Polling view of a resume extraction: status only, no resume text and no
 * queue payload (which carries the S3 URL).
 */
export class ResumeExtractionStatusDto {
  @ApiProperty()
  id: string;

  @ApiProperty()
  originalFileName: string;

  @ApiPropertyOptional({ enum: QueueMessageStatus, nullable: true })
  status: QueueMessageStatus | null;

  @ApiPropertyOptional({ nullable: true })
  errorDetails: string | null;

  @ApiProperty()
  createdAt: Date;

  @ApiPropertyOptional({ nullable: true })
  completedAt: Date | null;

  constructor(extract: ExtractedResumeContent) {
    this.id = extract.id;
    this.originalFileName = extract.originalFileName;
    this.status = extract.queueMessage?.status ?? null;
    this.errorDetails = extract.queueMessage?.errorDetails ?? null;
    this.createdAt = extract.createdAt;
    this.completedAt = extract.queueMessage?.completedAt ?? null;
  }
}
