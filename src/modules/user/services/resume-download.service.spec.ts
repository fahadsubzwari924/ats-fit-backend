import { ConfigService } from '@nestjs/config';
import { ResumeDownloadService } from './resume-download.service';
import { ResumeFileRepository } from '../repositories/resume-file.repository';
import { S3Service } from '../../../shared/modules/external/services/s3.service';
import { CircuitBreakerService } from '../../../shared/services/circuit-breaker.service';
import { NotFoundException } from '../../../shared/exceptions/custom-http-exceptions';
import { ERROR_CODES } from '../../../shared/constants/error-codes';

/** Uses the real S3Service with dummy credentials: presigning is offline. */
describe('ResumeDownloadService', () => {
  const USER_ID = 'user-1';
  const EXTRACT_ID = 'extract-1';
  const BUCKET = 'candidates-resumes';
  const now = new Date('2026-12-17T10:00:00.000Z');
  const config: Record<string, string> = {
    AWS_BUCKET_REGION: 'us-east-1',
    AWS_ACCESS_KEY_ID: 'AKIATESTTESTTESTTEST',
    AWS_SECRET_ACCESS_KEY: 'test-secret',
    AWS_S3_CANDIDATES_RESUMES_BUCKET: BUCKET,
  };
  const configService = {
    get: (key: string) => config[key],
  } as unknown as ConfigService;
  const s3Service = new S3Service(
    configService,
    {} as unknown as CircuitBreakerService,
  );
  const fileOf = (fileName: string) => ({
    id: 'resume-1',
    fileName,
    s3Url: `https://${BUCKET}.s3.us-east-1.amazonaws.com/user-1-1700000000000-cv%20final.pdf`,
  });

  let files: {
    findActiveFile: jest.Mock;
    findArchivedExtract: jest.Mock;
    findFile: jest.Mock;
  };
  let service: ResumeDownloadService;

  beforeEach(() => {
    files = {
      findActiveFile: jest.fn().mockResolvedValue(null),
      findArchivedExtract: jest.fn().mockResolvedValue(null),
      findFile: jest.fn().mockResolvedValue(null),
    };
    service = new ResumeDownloadService(
      files as unknown as ResumeFileRepository,
      s3Service,
      configService,
    );
  });

  const expectNotFound = async (
    attempt: Promise<unknown>,
    errorCode: string,
  ): Promise<void> => {
    const error = await attempt.catch((caught: unknown) => caught);
    expect(error).toBeInstanceOf(NotFoundException);
    expect((error as NotFoundException).getResponse()).toMatchObject({
      errorCode,
    });
  };

  const expectSignedDownload = (
    link: { url: string; expiresAt: Date; fileName: string },
    fileName: string,
    disposition: string,
  ) => {
    const url = new URL(link.url);
    expect(url.hostname).toBe(`${BUCKET}.s3.us-east-1.amazonaws.com`);
    expect(decodeURIComponent(url.pathname)).toBe(
      '/user-1-1700000000000-cv final.pdf',
    );
    expect(url.searchParams.get('X-Amz-Expires')).toBe('300');
    expect(url.searchParams.get('response-content-disposition')).toBe(
      disposition,
    );
    expect(link.expiresAt).toEqual(new Date('2026-12-17T10:05:00.000Z'));
    expect(link.fileName).toBe(fileName);
  };

  describe('active resume', () => {
    it('signs a 5 minute attachment download of the own active file', async () => {
      files.findActiveFile.mockResolvedValue(fileOf('cv final.pdf'));

      const link = await service.getActiveResumeDownload(USER_ID, now);

      expect(files.findActiveFile).toHaveBeenCalledWith(USER_ID);
      expectSignedDownload(
        link,
        'cv final.pdf',
        `attachment; filename="cv final.pdf"; filename*=UTF-8''cv%20final.pdf`,
      );
    });

    it('keeps a non-ASCII file name with RFC 5987 encoding', async () => {
      files.findActiveFile.mockResolvedValue(fileOf('Résumé Zoë.pdf'));

      const link = await service.getActiveResumeDownload(USER_ID, now);

      expectSignedDownload(
        link,
        'Résumé Zoë.pdf',
        `attachment; filename="R_sum_ Zo_.pdf"; filename*=UTF-8''R%C3%A9sum%C3%A9%20Zo%C3%AB.pdf`,
      );
    });

    it('404s when the user has no active file (e.g. another user)', async () => {
      await expectNotFound(
        service.getActiveResumeDownload(USER_ID, now),
        ERROR_CODES.RESUME_NOT_FOUND,
      );
    });
  });

  describe('past resume', () => {
    it('signs the linked file of an own archived extract within retention', async () => {
      files.findArchivedExtract.mockResolvedValue({
        id: EXTRACT_ID,
        resumeId: 'resume-1',
      });
      files.findFile.mockResolvedValue(fileOf('old cv.pdf'));

      const link = await service.getPastResumeDownload(
        USER_ID,
        EXTRACT_ID,
        now,
      );

      expect(files.findArchivedExtract).toHaveBeenCalledWith(
        USER_ID,
        EXTRACT_ID,
        new Date('2026-09-18T10:00:00.000Z'),
      );
      expect(files.findFile).toHaveBeenCalledWith(USER_ID, 'resume-1');
      expectSignedDownload(
        link,
        'old cv.pdf',
        `attachment; filename="old cv.pdf"; filename*=UTF-8''old%20cv.pdf`,
      );
    });

    it('404s when the extract is not an archived one of the user within 90 days', async () => {
      await expectNotFound(
        service.getPastResumeDownload(USER_ID, EXTRACT_ID, now),
        ERROR_CODES.PAST_RESUME_NOT_FOUND,
      );
      expect(files.findFile).not.toHaveBeenCalled();
    });

    it('404s when the extract has no linked file', async () => {
      files.findArchivedExtract.mockResolvedValue({
        id: EXTRACT_ID,
        resumeId: null,
      });

      await expectNotFound(
        service.getPastResumeDownload(USER_ID, EXTRACT_ID, now),
        ERROR_CODES.RESUME_FILE_NOT_AVAILABLE,
      );
      expect(files.findFile).not.toHaveBeenCalled();
    });

    it('404s when the linked file is gone or not the user’s', async () => {
      files.findArchivedExtract.mockResolvedValue({
        id: EXTRACT_ID,
        resumeId: 'resume-1',
      });

      await expectNotFound(
        service.getPastResumeDownload(USER_ID, EXTRACT_ID, now),
        ERROR_CODES.RESUME_FILE_NOT_AVAILABLE,
      );
    });
  });
});
