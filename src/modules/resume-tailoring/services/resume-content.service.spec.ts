import { Test } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { ResumeContentService } from './resume-content.service';
import { ExtractedResumeContent } from '../../../database/entities/extracted-resume-content.entity';
import { QueueMessageStatus } from '../../../shared/enums/queue-message.enum';
import { InMemoryRepository } from '../../../test-support/in-memory-repository';

describe('ResumeContentService.getExtractionStatus', () => {
  const USER_ID = 'user-1';
  let service: ResumeContentService;
  let extracts: InMemoryRepository<ExtractedResumeContent>;

  beforeEach(async () => {
    extracts = new InMemoryRepository([
      {
        id: 'extract-1',
        userId: USER_ID,
        isActive: true,
        originalFileName: 'cv.pdf',
        extractedText: 'full resume text',
        usageCount: 0,
        createdAt: new Date('2026-12-01T10:00:00Z'),
        updatedAt: new Date('2026-12-01T10:01:00Z'),
        queueMessage: {
          status: QueueMessageStatus.COMPLETED,
          payload: {
            fileName: 'cv.pdf',
            fileHash: 'hash-1',
            s3Url: 'https://bucket.s3.us-east-1.amazonaws.com/user-1-cv.pdf',
          },
          errorDetails: null,
          completedAt: new Date('2026-12-01T10:01:00Z'),
        },
      } as unknown as ExtractedResumeContent,
    ]);

    const moduleRef = await Test.createTestingModule({
      providers: [
        ResumeContentService,
        {
          provide: getRepositoryToken(ExtractedResumeContent),
          useValue: extracts,
        },
      ],
    }).compile();
    service = moduleRef.get(ResumeContentService);
  });

  it('returns only the status fields, without text or queue payload', async () => {
    const status = await service.getExtractionStatus('extract-1', USER_ID);

    expect(status).toEqual({
      id: 'extract-1',
      originalFileName: 'cv.pdf',
      status: QueueMessageStatus.COMPLETED,
      errorDetails: null,
      createdAt: new Date('2026-12-01T10:00:00Z'),
      completedAt: new Date('2026-12-01T10:01:00Z'),
    });
  });

  it('lists processed resumes without the storage URL of the file', async () => {
    const [processed] = await service.getUserExtractedResumes(USER_ID);

    expect(processed.queueMessage.payload).toEqual({
      fileName: 'cv.pdf',
      fileHash: 'hash-1',
    });
    expect(processed.originalFileName).toBe('cv.pdf');
    expect(JSON.stringify(processed)).not.toContain('amazonaws');
    expect(extracts.rows[0].queueMessage.payload.s3Url).toBeDefined();
  });

  it('has no side effects when polled', async () => {
    await service.getExtractionStatus('extract-1', USER_ID);
    await service.getExtractionStatus('extract-1', USER_ID);

    expect(extracts.save).not.toHaveBeenCalled();
    expect(extracts.rows[0].usageCount).toBe(0);
  });

  it('returns null for another user', async () => {
    await expect(
      service.getExtractionStatus('extract-1', 'someone-else'),
    ).resolves.toBeNull();
  });
});
