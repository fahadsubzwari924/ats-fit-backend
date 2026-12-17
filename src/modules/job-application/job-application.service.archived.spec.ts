import { Test } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { JobApplicationService } from './job-application.service';
import { JobApplication } from '../../database/entities/job-application.entity';
import { ResumeGeneration } from '../../database/entities/resume-generations.entity';
import { User } from '../../database/entities/user.entity';
import { FieldSelectionService } from '../../shared/services/field-selection.service';
import { JobApplicationNoteService } from './services/job-application-note.service';

describe('JobApplicationService archived rows (T2)', () => {
  const userId = 'aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee';
  const ARCHIVED_FILTER = 'archived_at IS NULL';
  let service: JobApplicationService;
  let conditions: string[];

  beforeEach(async () => {
    conditions = [];
    const queryBuilder = {
      leftJoinAndSelect: jest.fn().mockReturnThis(),
      where: jest.fn(function (this: unknown, condition: string) {
        conditions.push(condition);
        return this;
      }),
      andWhere: jest.fn(function (this: unknown, condition: string) {
        conditions.push(condition);
        return this;
      }),
      orderBy: jest.fn().mockReturnThis(),
      limit: jest.fn().mockReturnThis(),
      offset: jest.fn().mockReturnThis(),
      getCount: jest.fn(() => Promise.resolve(0)),
      getMany: jest.fn(() => Promise.resolve([])),
    };
    const module = await Test.createTestingModule({
      providers: [
        JobApplicationService,
        {
          provide: JobApplicationNoteService,
          useValue: { recordLegacyNotesField: jest.fn() },
        },
        {
          provide: getRepositoryToken(JobApplication),
          useValue: { createQueryBuilder: jest.fn(() => queryBuilder) },
        },
        { provide: getRepositoryToken(ResumeGeneration), useValue: {} },
        { provide: getRepositoryToken(User), useValue: {} },
        { provide: FieldSelectionService, useValue: {} },
      ],
    }).compile();
    service = module.get(JobApplicationService);
  });

  const hasArchivedFilter = (): boolean =>
    conditions.some((condition) => condition.endsWith(ARCHIVED_FILTER));

  it('list excludes archived by default', async () => {
    await service.getJobApplications({ user_id: userId });
    expect(hasArchivedFilter()).toBe(true);
  });

  it('list includes archived with include_archived', async () => {
    await service.getJobApplications({
      user_id: userId,
      include_archived: true,
    });
    expect(hasArchivedFilter()).toBe(false);
  });

  it('stats exclude archived unless asked', async () => {
    await service.getJobApplicationStats({ userId });
    expect(hasArchivedFilter()).toBe(true);
    conditions = [];
    await service.getJobApplicationStats({ userId }, true);
    expect(hasArchivedFilter()).toBe(false);
  });
});
