import { TailoringRunTrayService } from './tailoring-run-tray.service';
import type { ResumeGeneration } from '../../../database/entities/resume-generations.entity';

describe('jobs tray: cover letters being written', () => {
  it('lists a letter being written as an active cover_letter item', async () => {
    const query = {
      where: jest.fn().mockReturnThis(),
      andWhere: jest.fn().mockReturnThis(),
      orderBy: jest.fn().mockReturnThis(),
      take: jest.fn().mockReturnThis(),
      getMany: jest.fn().mockResolvedValue([]),
    };
    const startedAt = new Date('2026-12-18T10:00:00Z');
    const coverLetters = {
      findWriting: jest.fn().mockResolvedValue([
        {
          id: 'gen-1',
          job_application_id: 'job-1',
          job_position: 'Engineer',
          company_name: 'Acme',
          cover_letter_started_at: startedAt,
        } as ResumeGeneration,
      ]),
    };
    const service = new TailoringRunTrayService(
      { createQueryBuilder: () => query } as never,
      { build: jest.fn().mockResolvedValue([]) } as never,
      { findRecent: jest.fn().mockResolvedValue([]) } as never,
      coverLetters as never,
    );
    await expect(
      service.list('user-1', { activeOnly: false, sinceMs: 60_000 }),
    ).resolves.toEqual({
      items: [
        {
          kind: 'cover_letter',
          id: 'gen-1',
          generationId: 'gen-1',
          jobApplicationId: 'job-1',
          jobPosition: 'Engineer',
          companyName: 'Acme',
          status: 'processing',
          createdAt: startedAt.toISOString(),
          startedAt: startedAt.toISOString(),
        },
      ],
      activeCount: 1,
    });
    expect(coverLetters.findWriting).toHaveBeenCalledWith('user-1');
  });
});
