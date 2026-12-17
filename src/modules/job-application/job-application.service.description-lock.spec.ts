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
import { BadRequestException } from '../../shared/exceptions/custom-http-exceptions';
import { ERROR_CODES } from '../../shared/constants/error-codes';

describe('JobApplicationService.updateJobApplication description lock', () => {
  const userId = 'aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee';
  const applicationId = '99999999-2222-4333-8444-555555555555';
  const savedDescription = 'We are hiring a backend engineer. '.repeat(3);

  let service: JobApplicationService;
  let storedRow: Partial<JobApplication>;
  let save: jest.Mock;

  beforeEach(async () => {
    storedRow = {
      id: applicationId,
      user_id: userId,
      status: ApplicationStatus.WISHLIST,
      job_description: savedDescription,
      status_history: [],
    };
    const queryBuilder = {
      leftJoinAndSelect: jest.fn().mockReturnThis(),
      where: jest.fn().mockReturnThis(),
      andWhere: jest.fn().mockReturnThis(),
      getOne: jest.fn(() => Promise.resolve({ ...storedRow })),
    };
    save = jest.fn((row: JobApplication) => Promise.resolve(row));

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        JobApplicationService,
        {
          provide: JobApplicationNoteService,
          useValue: { recordLegacyNotesField: jest.fn() },
        },
        {
          provide: getRepositoryToken(JobApplication),
          useValue: { createQueryBuilder: jest.fn(() => queryBuilder), save },
        },
        { provide: getRepositoryToken(ResumeGeneration), useValue: {} },
        { provide: getRepositoryToken(User), useValue: {} },
        { provide: FieldSelectionService, useValue: {} },
      ],
    }).compile();

    service = module.get(JobApplicationService);
  });

  it('rejects a changed description with JOB_DESCRIPTION_LOCKED', async () => {
    const update = service.updateJobApplication(
      applicationId,
      { job_description: 'A completely different job description.' },
      { userId },
    );

    await expect(update).rejects.toBeInstanceOf(BadRequestException);
    await expect(update).rejects.toMatchObject({
      status: 400,
      response: { errorCode: ERROR_CODES.JOB_DESCRIPTION_LOCKED },
    });
    expect(save).not.toHaveBeenCalled();
  });

  it('rejects clearing a saved description', async () => {
    await expect(
      service.updateJobApplication(
        applicationId,
        { job_description: '' },
        { userId },
      ),
    ).rejects.toMatchObject({
      response: { errorCode: ERROR_CODES.JOB_DESCRIPTION_LOCKED },
    });
  });

  it('accepts the same description sent again', async () => {
    const updated = await service.updateJobApplication(
      applicationId,
      {
        job_description: `  ${savedDescription}  `,
        next_action: 'call Friday',
      },
      { userId },
    );

    expect(updated.next_action).toBe('call Friday');
  });

  it('accepts updates that do not touch the description', async () => {
    await expect(
      service.updateJobApplication(applicationId, { notes: 'x' }, { userId }),
    ).resolves.toBeDefined();
  });

  it('lets a tracked-only job get a description once', async () => {
    storedRow.job_description = null;
    const newDescription = 'Now pasted: a backend engineer role.';

    const updated = await service.updateJobApplication(
      applicationId,
      { job_description: newDescription },
      { userId },
    );

    expect(updated.job_description).toBe(newDescription);
  });
});
