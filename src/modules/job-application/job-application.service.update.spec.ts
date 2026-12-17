import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { JobApplicationService } from './job-application.service';
import {
  JobApplication,
  ApplicationStatus,
} from '../../database/entities/job-application.entity';
import { ResumeGeneration } from '../../database/entities/resume-generations.entity';
import { User } from '../../database/entities/user.entity';
import { FieldSelectionService } from '../../shared/services/field-selection.service';
import { JobApplicationNoteService } from './services/job-application-note.service';

describe('JobApplicationService.updateJobApplication applied_at', () => {
  const userId = 'aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee';
  const applicationId = '99999999-2222-4333-8444-555555555555';
  const existingDate = new Date('2025-12-01T00:00:00.000Z');

  let service: JobApplicationService;
  let recordLegacyNotesField: jest.Mock;
  let storedRow: Partial<JobApplication>;

  const buildRow = (
    status: ApplicationStatus,
    appliedAt: Date | null,
  ): Partial<JobApplication> => ({
    id: applicationId,
    user_id: userId,
    status,
    applied_at: appliedAt,
    status_history: [],
  });

  beforeEach(async () => {
    storedRow = buildRow(ApplicationStatus.WISHLIST, null);
    recordLegacyNotesField = jest.fn();
    const queryBuilder = {
      leftJoinAndSelect: jest.fn().mockReturnThis(),
      where: jest.fn().mockReturnThis(),
      andWhere: jest.fn().mockReturnThis(),
      getOne: jest.fn(() => Promise.resolve({ ...storedRow })),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        JobApplicationService,
        {
          provide: JobApplicationNoteService,
          useValue: { recordLegacyNotesField },
        },
        {
          provide: getRepositoryToken(JobApplication),
          useValue: {
            createQueryBuilder: jest.fn(() => queryBuilder),
            save: jest.fn((row: JobApplication) => Promise.resolve(row)),
          },
        },
        { provide: getRepositoryToken(ResumeGeneration), useValue: {} },
        { provide: getRepositoryToken(User), useValue: {} },
        { provide: FieldSelectionService, useValue: {} },
      ],
    }).compile();

    service = module.get(JobApplicationService);
  });

  it('sets applied_at to now when a saved job is marked applied without a date', async () => {
    const before = Date.now();
    const updated = await service.updateJobApplication(
      applicationId,
      { status: ApplicationStatus.APPLIED },
      { userId },
    );

    expect(updated.status).toBe(ApplicationStatus.APPLIED);
    expect(updated.applied_at.getTime()).toBeGreaterThanOrEqual(before - 1000);
  });

  it('keeps the client-sent applied_at', async () => {
    const iso = '2026-03-01T09:00:00.000Z';
    const updated = await service.updateJobApplication(
      applicationId,
      { status: ApplicationStatus.APPLIED, applied_at: iso },
      { userId },
    );

    expect(updated.applied_at.toISOString()).toBe(iso);
  });

  it('never overwrites an existing applied date', async () => {
    storedRow = buildRow(ApplicationStatus.WISHLIST, existingDate);
    const updated = await service.updateJobApplication(
      applicationId,
      { status: ApplicationStatus.APPLIED },
      { userId },
    );

    expect(updated.applied_at).toEqual(existingDate);
  });

  it('does not set applied_at for other status changes', async () => {
    const updated = await service.updateJobApplication(
      applicationId,
      { status: ApplicationStatus.SCREENING },
      { userId },
    );

    expect(updated.applied_at ?? null).toBeNull();
  });

  it('turns the old notes field into a dated note instead of writing the column', async () => {
    const updated = await service.updateJobApplication(
      applicationId,
      { notes: 'Ask about the team' },
      { userId },
    );
    expect(updated.notes).toBeUndefined();
    expect(recordLegacyNotesField).toHaveBeenCalledWith(
      applicationId,
      userId,
      'Ask about the team',
    );
  });
});
