import { NotFoundException } from '../../../shared/exceptions/custom-http-exceptions';
import { ExtractedResumeContent } from '../../../database/entities/extracted-resume-content.entity';
import { PastResumeRepository } from '../repositories/past-resume.repository';
import { PastResumesService } from './past-resumes.service';

const DAY_MS = 24 * 60 * 60 * 1000;
const NOW = new Date('2026-12-17T12:00:00.000Z');
const daysAgo = (days: number): Date => new Date(NOW.getTime() - days * DAY_MS);

const extract = (
  fields: Partial<ExtractedResumeContent>,
): ExtractedResumeContent =>
  ({
    originalFileName: 'cv.pdf',
    fileSize: 0,
    resumeId: null,
    createdAt: daysAgo(30),
    ...fields,
  }) as ExtractedResumeContent;

describe('PastResumesService', () => {
  let repository: jest.Mocked<
    Pick<
      PastResumeRepository,
      | 'findArchivedExtracts'
      | 'findArchivedExtractContent'
      | 'findFiles'
      | 'countQuestionsByExtract'
      | 'findAnsweredQuestions'
    >
  >;
  let service: PastResumesService;

  beforeEach(() => {
    repository = {
      findArchivedExtracts: jest.fn().mockResolvedValue([]),
      findArchivedExtractContent: jest.fn().mockResolvedValue(null),
      findFiles: jest.fn().mockResolvedValue([]),
      countQuestionsByExtract: jest.fn().mockResolvedValue(new Map()),
      findAnsweredQuestions: jest.fn().mockResolvedValue([]),
    };
    service = new PastResumesService(
      repository as unknown as PastResumeRepository,
    );
  });

  describe('listPastResumes', () => {
    it('asks only for this user, within retention, and keeps the newest-archived-first order', async () => {
      repository.findArchivedExtracts.mockResolvedValue([
        extract({ id: 'newer', archivedAt: daysAgo(1) }),
        extract({ id: 'older', archivedAt: daysAgo(20) }),
      ]);

      const { items } = await service.listPastResumes('user-1', NOW);

      expect(repository.findArchivedExtracts).toHaveBeenCalledWith(
        'user-1',
        daysAgo(90),
      );
      expect(repository.countQuestionsByExtract).toHaveBeenCalledWith(
        'user-1',
        ['newer', 'older'],
      );
      expect(items.map((item) => item.extractId)).toEqual(['newer', 'older']);
    });

    it('marks a resume restorable only inside the restore window and dates its deletion', async () => {
      repository.findArchivedExtracts.mockResolvedValue([
        extract({ id: 'recent', archivedAt: daysAgo(2) }),
        extract({ id: 'old', archivedAt: daysAgo(8) }),
      ]);

      const [recent, old] = (await service.listPastResumes('user-1', NOW))
        .items;

      expect(recent.canRestore).toBe(true);
      expect(recent.restorableUntil).toEqual(
        new Date(daysAgo(2).getTime() + 7 * DAY_MS),
      );
      expect(recent.deletesAt).toEqual(
        new Date(daysAgo(2).getTime() + 90 * DAY_MS),
      );
      expect(old.canRestore).toBe(false);
    });

    it('takes name, upload date and size from the linked file, and counts its questions', async () => {
      repository.findArchivedExtracts.mockResolvedValue([
        extract({ id: 'e1', resumeId: 'file-1', archivedAt: daysAgo(1) }),
      ]);
      repository.findFiles.mockResolvedValue([
        {
          id: 'file-1',
          fileName: 'Alex CV.pdf',
          fileSize: 52_000,
          createdAt: daysAgo(40),
        },
      ]);
      repository.countQuestionsByExtract.mockResolvedValue(
        new Map([['e1', { answered: 3, total: 5 }]]),
      );

      const [item] = (await service.listPastResumes('user-1', NOW)).items;

      expect(repository.findFiles).toHaveBeenCalledWith('user-1', ['file-1']);
      expect(item).toMatchObject({
        fileName: 'Alex CV.pdf',
        uploadedAt: daysAgo(40),
        fileSize: 52_000,
        canDownload: true,
        pageCount: null,
        questionsAnswered: 3,
        questionsTotal: 5,
      });
    });

    it('falls back to the extract when no file is linked (unknown size is null, no questions is 0/0)', async () => {
      repository.findArchivedExtracts.mockResolvedValue([
        extract({ id: 'e1', archivedAt: daysAgo(1), createdAt: daysAgo(9) }),
      ]);

      const [item] = (await service.listPastResumes('user-1', NOW)).items;

      expect(item).toMatchObject({
        fileName: 'cv.pdf',
        uploadedAt: daysAgo(9),
        fileSize: null,
        canDownload: false,
        questionsAnswered: 0,
        questionsTotal: 0,
      });
    });
  });

  describe('getPastResume', () => {
    it('returns 404 when the extract is not an archived resume of this user', async () => {
      await expect(
        service.getPastResume('user-1', 'someone-elses-or-active', NOW),
      ).rejects.toBeInstanceOf(NotFoundException);
      expect(repository.findArchivedExtractContent).toHaveBeenCalledWith(
        'user-1',
        'someone-elses-or-active',
        daysAgo(90),
      );
    });

    it('returns the structured content and the answered questions only', async () => {
      const structuredContent = { title: 'Engineer' };
      repository.findArchivedExtractContent.mockResolvedValue(
        extract({
          id: 'e1',
          archivedAt: daysAgo(3),
          extractedText: 'RAW TEXT',
          structuredContent,
        } as unknown as Partial<ExtractedResumeContent>),
      );
      repository.findAnsweredQuestions.mockResolvedValue([
        { questionText: 'How many users?', answer: '2 million' },
      ]);

      const detail = await service.getPastResume('user-1', 'e1', NOW);

      expect(detail).toEqual({
        extractId: 'e1',
        fileName: 'cv.pdf',
        archivedAt: daysAgo(3),
        structuredContent,
        answeredQuestions: [
          { questionText: 'How many users?', answer: '2 million' },
        ],
      });
      expect(repository.findAnsweredQuestions).toHaveBeenCalledWith(
        'user-1',
        'e1',
      );
    });
  });
});
