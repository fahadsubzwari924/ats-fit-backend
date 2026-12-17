import { CoverLetterDownloadService } from './cover-letter-download.service';
import { CoverLetterViewService } from './cover-letter-view.service';
import { CoverLetterCreditService } from './cover-letter-credit.service';
import { FeatureType } from '../../../../database/entities/usage-tracking.entity';
import { ERROR_CODES } from '../../../../shared/constants/error-codes';
import {
  GENERATION_ID,
  USER_ID,
  letterState,
  readyState,
  writtenLetter,
} from '../__fixtures__/cover-letter-state.fixture';
import type { CoverLetterState } from '../interfaces/cover-letter-state.interface';

function setup(state: CoverLetterState) {
  const states = {
    findOwned: jest.fn().mockResolvedValue(state),
    markDownloaded: jest.fn().mockResolvedValue(undefined),
  };
  const pdf = {
    renderPdf: jest
      .fn()
      .mockResolvedValue({ buffer: Buffer.from('%PDF'), filename: 'x.pdf' }),
  };
  const views = new CoverLetterViewService(states as never, {} as never);
  const service = new CoverLetterDownloadService(
    states as never,
    views,
    pdf as never,
  );
  return { service, states, pdf };
}

describe('CoverLetterDownloadService', () => {
  it('renders the edited letter and records the download', async () => {
    const edited = { ...writtenLetter().coverLetter, opening: 'My edit.' };
    const t = setup(readyState({ edited }));
    await expect(t.service.download(GENERATION_ID, USER_ID)).resolves.toEqual({
      buffer: Buffer.from('%PDF'),
      filename: 'x.pdf',
    });
    expect(t.pdf.renderPdf).toHaveBeenCalledWith(
      expect.objectContaining({
        coverLetter: expect.objectContaining({ coverLetter: edited }),
        jobPosition: 'Engineer',
        companyName: 'Acme',
      }),
    );
    expect(t.states.markDownloaded).toHaveBeenCalledWith(
      GENERATION_ID,
      USER_ID,
    );
  });

  it('no letter is 404 and nothing is recorded', async () => {
    const t = setup(letterState());
    await expect(
      t.service.download(GENERATION_ID, USER_ID),
    ).rejects.toMatchObject({ status: 404 });
    expect(t.states.markDownloaded).not.toHaveBeenCalled();
  });
});

describe('CoverLetterCreditService', () => {
  const userContext = {
    userId: USER_ID,
    userType: 'registered',
    plan: 'freemium',
    ipAddress: '',
    userAgent: '',
  };

  it('403 RATE_LIMIT_EXCEEDED with usage details at the limit', async () => {
    const rateLimit = {
      checkRateLimit: jest.fn().mockResolvedValue({
        allowed: false,
        currentUsage: 3,
        limit: 3,
        remaining: 0,
        resetDate: new Date('2027-01-01'),
      }),
    };
    const credits = new CoverLetterCreditService(rateLimit as never);
    await expect(credits.assertCanWrite(userContext)).rejects.toMatchObject({
      status: 403,
      response: {
        errorCode: ERROR_CODES.RATE_LIMIT_EXCEEDED,
        details: expect.objectContaining({
          feature: FeatureType.COVER_LETTER,
          limit: 3,
        }),
      },
    });
  });

  it('a failed usage record is logged, not thrown (the letter is saved)', async () => {
    const rateLimit = {
      recordUsage: jest.fn().mockRejectedValue(new Error('db down')),
    };
    const credits = new CoverLetterCreditService(rateLimit as never);
    jest.spyOn(credits['logger'], 'error').mockImplementation(() => undefined);
    await expect(
      credits.recordWrite(userContext, GENERATION_ID),
    ).resolves.toBeUndefined();
    expect(rateLimit.recordUsage).toHaveBeenCalledWith(
      userContext,
      FeatureType.COVER_LETTER,
    );
  });
});
