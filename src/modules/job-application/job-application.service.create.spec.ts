import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { NotFoundException } from '@nestjs/common';
import { JobApplicationService } from './job-application.service';
import {
  JobApplication,
  ApplicationSource,
  ApplicationStatus,
} from '../../database/entities/job-application.entity';
import { ResumeGeneration } from '../../database/entities/resume-generations.entity';
import { User } from '../../database/entities/user.entity';
import { FieldSelectionService } from '../../shared/services/field-selection.service';
import { JobApplicationNoteService } from './services/job-application-note.service';

describe('JobApplicationService (create paths)', () => {
  const userId = 'aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee';
  const otherUserId = 'ffffffff-bbbb-4ccc-8ddd-eeeeeeeeeeee';
  const resumeGenerationId = '11111111-2222-4333-8444-555555555555';

  let service: JobApplicationService;
  let jobApplicationRepository: { create: jest.Mock; save: jest.Mock };
  let resumeGenerationRepository: { findOne: jest.Mock; update: jest.Mock };

  beforeEach(async () => {
    jobApplicationRepository = {
      create: jest.fn((row: Partial<JobApplication>) => row),
      save: jest.fn((row: Partial<JobApplication>) =>
        Promise.resolve({ id: 'ja-1', ...row }),
      ),
    };
    resumeGenerationRepository = {
      update: jest.fn(() => Promise.resolve({ affected: 1 })),
      findOne: jest.fn(
        ({ where }: { where: { id: string; user_id?: string } }) =>
          Promise.resolve(
            where.id === resumeGenerationId &&
              (where.user_id === undefined || where.user_id === userId)
              ? { id: resumeGenerationId, user_id: userId }
              : null,
          ),
      ),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        JobApplicationService,
        {
          provide: JobApplicationNoteService,
          useValue: { recordLegacyNotesField: jest.fn() },
        },
        {
          provide: getRepositoryToken(JobApplication),
          useValue: jobApplicationRepository,
        },
        {
          provide: getRepositoryToken(ResumeGeneration),
          useValue: resumeGenerationRepository,
        },
        {
          provide: getRepositoryToken(User),
          useValue: {
            findOne: jest.fn(({ where }: { where: { id: string } }) =>
              Promise.resolve({ id: where.id }),
            ),
          },
        },
        { provide: FieldSelectionService, useValue: {} },
      ],
    }).compile();

    service = module.get(JobApplicationService);
  });

  describe('trackTailoringApplication', () => {
    const trackInput = {
      userId,
      resumeGenerationId,
      companyName: 'Acme',
      jobPosition: 'Engineer',
      jobDescription: 'x'.repeat(40),
    };

    it('tracks a tailored job as saved (wishlist) with no applied date', async () => {
      const tracked = await service.trackTailoringApplication(trackInput);

      expect(tracked).toEqual(
        expect.objectContaining({
          status: ApplicationStatus.WISHLIST,
          application_source: ApplicationSource.TAILORED_RESUME,
          resume_generation_id: resumeGenerationId,
        }),
      );
      expect(tracked?.applied_at ?? null).toBeNull();
    });

    it('links the generation to the job it created', async () => {
      await service.trackTailoringApplication(trackInput);

      expect(resumeGenerationRepository.update).toHaveBeenCalledWith(
        { id: resumeGenerationId, user_id: userId },
        { job_application_id: 'ja-1' },
      );
    });

    it('records the initial status history entry as wishlist', async () => {
      const tracked = await service.trackTailoringApplication(trackInput);

      expect(tracked?.status_history).toEqual([
        expect.objectContaining({
          from: null,
          to: ApplicationStatus.WISHLIST,
          changed_by_user_id: userId,
        }),
      ]);
    });

    it('returns null when the generation is already tracked (unique index)', async () => {
      jobApplicationRepository.save.mockRejectedValueOnce({
        driverError: {
          code: '23505',
          constraint: 'uq_job_applications_resume_generation_id',
        },
      });

      await expect(
        service.trackTailoringApplication(trackInput),
      ).resolves.toBeNull();
    });
  });

  describe('createJobApplication resume ownership', () => {
    const createInput = {
      company_name: 'Acme',
      job_position: 'Engineer',
      job_description: 'x'.repeat(40),
      application_source: ApplicationSource.TAILORED_RESUME,
      resume_generation_id: resumeGenerationId,
    };

    it('scopes the resume generation lookup to the caller', async () => {
      await service.createJobApplication({ ...createInput, user_id: userId });

      expect(resumeGenerationRepository.findOne).toHaveBeenCalledWith({
        where: { id: resumeGenerationId, user_id: userId },
      });
    });

    it("rejects another user's resume generation as not found", async () => {
      await expect(
        service.createJobApplication({ ...createInput, user_id: otherUserId }),
      ).rejects.toThrow(NotFoundException);
      expect(jobApplicationRepository.save).not.toHaveBeenCalled();
    });
  });

  describe('createJobApplication dates (T3)', () => {
    it('saves follow_up_date and interview_scheduled_at', async () => {
      const created = await service.createJobApplication({
        user_id: userId,
        company_name: 'Acme',
        job_position: 'Engineer',
        application_source: ApplicationSource.DIRECT_APPLY,
        status: ApplicationStatus.APPLIED,
        applied_at: '2026-12-10T09:00:00.000Z',
        follow_up_date: '2026-12-17T09:00:00.000Z',
        interview_scheduled_at: '2026-12-20T15:00:00.000Z',
      });

      expect(created.follow_up_date.toISOString()).toBe(
        '2026-12-17T09:00:00.000Z',
      );
      expect(created.interview_scheduled_at.toISOString()).toBe(
        '2026-12-20T15:00:00.000Z',
      );
      expect(created.status_history[0]).toMatchObject({
        from: null,
        to: ApplicationStatus.APPLIED,
        effective_at: '2026-12-10T09:00:00.000Z',
      });
    });
  });
});
