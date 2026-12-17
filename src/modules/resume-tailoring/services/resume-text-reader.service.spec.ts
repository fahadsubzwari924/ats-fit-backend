import { ResumeTextReaderService } from './resume-text-reader.service';
import { ResumeService } from './resume.service';
import { ResumeReadingFailureReason } from '../enums/resume-reading.enum';
import { ResumeReadingError } from '../exceptions/resume-reading.error';

describe('ResumeTextReaderService', () => {
  const build = (overrides: Partial<Record<keyof ResumeService, jest.Mock>>) =>
    new ResumeTextReaderService({
      getResumeBufferFromS3: jest.fn().mockResolvedValue(Buffer.from('pdf')),
      extractTextFromResume: jest
        .fn()
        .mockResolvedValue(
          'Ada Lovelace. Engineer at Acme building analytical engines.',
        ),
      extractStructuredContentFromResume: jest.fn(),
      ...overrides,
    } as unknown as ResumeService);

  const reasonOf = async (promise: Promise<unknown>) => {
    const error = await promise.catch((e: unknown) => e);
    expect(error).toBeInstanceOf(ResumeReadingError);
    return error as ResumeReadingError;
  };

  it('returns the text of a normal PDF', async () => {
    await expect(build({}).readText('url', 'cv.pdf')).resolves.toContain('Ada');
  });

  it('an image-only PDF fails with no_text and is not retried', async () => {
    const error = await reasonOf(
      build({
        extractTextFromResume: jest.fn().mockResolvedValue(' \n\n 1 \n'),
      }).readText('url', 'cv.pdf'),
    );
    expect(error.reason).toBe(ResumeReadingFailureReason.NO_TEXT);
    expect(error.isRetryable).toBe(false);
  });

  it('a storage failure is storage_error and retryable', async () => {
    const error = await reasonOf(
      build({
        getResumeBufferFromS3: jest
          .fn()
          .mockRejectedValue(new Error('timeout')),
      }).readText('url', 'cv.pdf'),
    );
    expect(error.reason).toBe(ResumeReadingFailureReason.STORAGE_ERROR);
    expect(error.isRetryable).toBe(true);
  });

  it('a PDF parse failure is extraction_failed and retryable', async () => {
    const error = await reasonOf(
      build({
        extractTextFromResume: jest
          .fn()
          .mockRejectedValue(new Error('bad XRef entry')),
      }).readText('url', 'cv.pdf'),
    );
    expect(error.reason).toBe(ResumeReadingFailureReason.EXTRACTION_FAILED);
    expect(error.isRetryable).toBe(true);
  });

  it('an AI extraction failure is extraction_failed', async () => {
    const error = await reasonOf(
      build({
        extractStructuredContentFromResume: jest
          .fn()
          .mockRejectedValue(new Error('bad json')),
      }).readStructure('text'),
    );
    expect(error.reason).toBe(ResumeReadingFailureReason.EXTRACTION_FAILED);
  });
});
