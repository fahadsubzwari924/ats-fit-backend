import { Test } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { ConfigService } from '@nestjs/config';
import { IsNull } from 'typeorm';
import { ResumeService } from './resume.service';
import { ResumeGeneration } from '../../../database/entities/resume-generations.entity';
import { Resume } from '../../../database/entities/resume.entity';
import { User } from '../../../database/entities/user.entity';
import { ResumeTemplateService } from './resume-templates.service';
import { TailoredResumePdfStorageService } from './tailored-resume-pdf-storage.service';
import { AIContentService } from '../../../shared/services/ai-content.service';
import { S3Service } from '../../../shared/modules/external/services/s3.service';

describe('ResumeService.downloadResumeGeneration records the download (Q16)', () => {
  let service: ResumeService;
  let generationRepository: { findOne: jest.Mock; update: jest.Mock };

  beforeEach(async () => {
    generationRepository = {
      findOne: jest.fn(({ where }: { where: { user_id: string } }) =>
        Promise.resolve(
          where.user_id === 'user-1'
            ? { id: 'gen-1', pdf_s3_key: 'key', job_position: 'Engineer' }
            : null,
        ),
      ),
      update: jest.fn(() => Promise.resolve({ affected: 1 })),
    };
    const module = await Test.createTestingModule({
      providers: [
        ResumeService,
        { provide: ResumeTemplateService, useValue: {} },
        { provide: AIContentService, useValue: {} },
        { provide: ConfigService, useValue: { get: jest.fn() } },
        {
          provide: S3Service,
          useValue: {
            getObject: jest.fn(() => Promise.resolve(Buffer.from('pdf'))),
          },
        },
        {
          provide: TailoredResumePdfStorageService,
          useValue: { getBucketForTailoredPdfs: () => 'bucket' },
        },
        {
          provide: getRepositoryToken(ResumeGeneration),
          useValue: generationRepository,
        },
        { provide: getRepositoryToken(Resume), useValue: {} },
        {
          provide: getRepositoryToken(User),
          useValue: {
            findOne: jest.fn(() => Promise.resolve({ full_name: 'Ana' })),
          },
        },
      ],
    }).compile();
    service = module.get(ResumeService);
  });

  it('stores the first download date only (later downloads keep it)', async () => {
    await service.downloadResumeGeneration('gen-1', 'user-1');
    expect(generationRepository.update).toHaveBeenCalledWith(
      { id: 'gen-1', user_id: 'user-1', pdf_downloaded_at: IsNull() },
      { pdf_downloaded_at: expect.any(Date) },
    );
  });

  it("does not record anything for another user's generation", async () => {
    await expect(
      service.downloadResumeGeneration('gen-1', 'user-2'),
    ).rejects.toMatchObject({ status: 404 });
    expect(generationRepository.update).not.toHaveBeenCalled();
  });
});
