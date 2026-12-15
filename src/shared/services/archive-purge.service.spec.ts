import { Test } from '@nestjs/testing';
import { ConfigService } from '@nestjs/config';
import { getRepositoryToken } from '@nestjs/typeorm';
import { FindOperator } from 'typeorm';
import { CronExpression } from '@nestjs/schedule';
import {
  SCHEDULE_CRON_OPTIONS,
  SCHEDULER_NAME,
} from '@nestjs/schedule/dist/schedule.constants';
import { ArchivePurgeService } from './archive-purge.service';
import { ExtractedResumeContent } from '../../database/entities/extracted-resume-content.entity';
import { Resume } from '../../database/entities/resume.entity';
import { S3Service } from '../modules/external/services/s3.service';
import {
  ARCHIVE_PURGE_JOB_NAME,
  RESUME_REPLACEMENT,
} from '../constants/resume-replacement.constants';

type ArchivableRow = {
  id: string;
  isActive: boolean;
  archivedAt: Date | null;
  s3Url?: string;
};

const DAY_MS = 24 * 60 * 60 * 1000;
const BUCKET = 'candidates-bucket';

/** In-memory repository honouring the equality / LessThan filters the purge uses. */
function createFakeArchiveRepository<T extends ArchivableRow>(rows: T[]) {
  const matches = (row: T, where: Record<string, unknown>): boolean =>
    Object.entries(where).every(([key, expected]) => {
      const actual = row[key as keyof T] as unknown;
      if (expected instanceof FindOperator) {
        if (expected.type !== 'lessThan') {
          throw new Error(`Unsupported operator ${expected.type}`);
        }
        return actual instanceof Date && actual < (expected.value as Date);
      }
      return actual === expected;
    });

  return {
    rows,
    find: jest.fn(({ where }: { where: Record<string, unknown> }) =>
      Promise.resolve(rows.filter((row) => matches(row, where))),
    ),
    remove: jest.fn((toRemove: T[]) => {
      for (const row of toRemove) rows.splice(rows.indexOf(row), 1);
      return Promise.resolve(toRemove);
    }),
  };
}

describe('ArchivePurgeService', () => {
  const daysAgo = (days: number): Date => new Date(Date.now() - days * DAY_MS);
  const retention = RESUME_REPLACEMENT.ARCHIVE_RETENTION_DAYS;

  async function buildService(
    extracts: ArchivableRow[],
    resumes: ArchivableRow[],
  ) {
    const extractRepo = createFakeArchiveRepository(extracts);
    const resumeRepo = createFakeArchiveRepository(resumes);
    const s3Service = {
      extractS3KeyFromUrl: jest.fn((url: string) => url.split('/').pop()),
      deleteObject: jest.fn().mockResolvedValue(undefined),
    };
    const moduleRef = await Test.createTestingModule({
      providers: [
        ArchivePurgeService,
        {
          provide: getRepositoryToken(ExtractedResumeContent),
          useValue: extractRepo,
        },
        { provide: getRepositoryToken(Resume), useValue: resumeRepo },
        { provide: S3Service, useValue: s3Service },
        { provide: ConfigService, useValue: { get: () => BUCKET } },
      ],
    }).compile();

    return {
      service: moduleRef.get(ArchivePurgeService),
      extractRepo,
      resumeRepo,
      s3Service,
    };
  }

  it('deletes archives older than the retention window, including the S3 object', async () => {
    const { service, extractRepo, resumeRepo, s3Service } = await buildService(
      [
        {
          id: 'old-extract',
          isActive: false,
          archivedAt: daysAgo(retention + 1),
        },
      ],
      [
        {
          id: 'old-resume',
          isActive: false,
          archivedAt: daysAgo(retention + 1),
          s3Url: 'https://bucket.s3.region.amazonaws.com/old-resume.pdf',
        },
      ],
    );

    await service.purgeOldArchives();

    expect(extractRepo.rows).toHaveLength(0);
    expect(resumeRepo.rows).toHaveLength(0);
    expect(s3Service.deleteObject).toHaveBeenCalledWith({
      bucketName: BUCKET,
      key: 'old-resume.pdf',
    });
  });

  it('keeps archives newer than the retention window and active resumes', async () => {
    const { service, extractRepo, resumeRepo, s3Service } = await buildService(
      [
        { id: 'recent', isActive: false, archivedAt: daysAgo(retention - 1) },
        { id: 'active', isActive: true, archivedAt: null },
      ],
      [
        {
          id: 'recent-resume',
          isActive: false,
          archivedAt: daysAgo(retention - 1),
          s3Url: 'https://bucket/recent.pdf',
        },
        {
          id: 'active-resume',
          isActive: true,
          archivedAt: null,
          s3Url: 'https://bucket/active.pdf',
        },
      ],
    );

    await service.purgeOldArchives();

    expect(extractRepo.rows.map((r) => r.id)).toEqual(['recent', 'active']);
    expect(resumeRepo.rows.map((r) => r.id)).toEqual([
      'recent-resume',
      'active-resume',
    ]);
    expect(s3Service.deleteObject).not.toHaveBeenCalled();
  });

  it('still removes the row when the S3 delete fails', async () => {
    const { service, resumeRepo, s3Service } = await buildService(
      [],
      [
        {
          id: 'old-resume',
          isActive: false,
          archivedAt: daysAgo(retention + 5),
          s3Url: 'https://bucket/old.pdf',
        },
      ],
    );
    s3Service.deleteObject.mockRejectedValueOnce(new Error('S3 down'));

    await service.purgeOldArchives();

    expect(resumeRepo.rows).toHaveLength(0);
  });

  it('is scheduled to run daily', () => {
    const cronOptions = Reflect.getMetadata(
      SCHEDULE_CRON_OPTIONS,
      ArchivePurgeService.prototype.purgeOldArchives,
    ) as { cronTime: string } | undefined;
    const schedulerName = Reflect.getMetadata(
      SCHEDULER_NAME,
      ArchivePurgeService.prototype.purgeOldArchives,
    ) as string | undefined;

    expect(cronOptions?.cronTime).toBe(CronExpression.EVERY_DAY_AT_3AM);
    expect(schedulerName).toBe(ARCHIVE_PURGE_JOB_NAME);
  });
});
