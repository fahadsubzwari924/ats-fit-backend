import { CoverLetterWritingService } from './cover-letter-writing.service';
import { CoverLetterViewService } from './cover-letter-view.service';
import { CoverLetterStatus } from '../enums/cover-letter-status.enum';
import { COVER_LETTER_WRITING_STALE_MS } from '../constants/cover-letter.constants';
import {
  GENERATION_ID,
  USER_ID,
  letterState,
  readyState,
  writtenLetter,
} from '../__fixtures__/cover-letter-state.fixture';
import type { CoverLetterState } from '../interfaces/cover-letter-state.interface';
import { ForbiddenException } from '../../../../shared/exceptions/custom-http-exceptions';

const userContext = {
  userId: USER_ID,
  userType: 'registered',
  plan: 'freemium',
  ipAddress: '127.0.0.1',
  userAgent: 'jest',
};
const writingInput = {
  jobAnalysis: { title: 'Engineer' },
  candidateContent: { contactInfo: { name: 'Sam' } },
  companyName: 'Acme',
  jobPosition: 'Engineer',
};

/**
 * An in-memory row with the repository's conditional UPDATEs, so the
 * claim / complete / fail rules are exercised, not just mocked.
 */
function setup(initial: CoverLetterState) {
  let row = { ...initial };
  const states = {
    findOwned: jest.fn((id: string, userId: string) =>
      Promise.resolve(
        id === GENERATION_ID && userId === USER_ID ? { ...row } : null,
      ),
    ),
    findWritingInput: jest.fn().mockResolvedValue(writingInput),
    claimWriting: jest.fn(
      (_id: string, _user: string, startedAt: Date, staleBefore: Date) => {
        const isLive =
          row.status === CoverLetterStatus.WRITING &&
          !!row.startedAt &&
          row.startedAt >= staleBefore;
        if (row.written || isLive) return Promise.resolve(false);
        row = { ...row, status: CoverLetterStatus.WRITING, startedAt };
        return Promise.resolve(true);
      },
    ),
    completeWriting: jest.fn((_id: string, startedAt: Date, letter) => {
      if (row.written || row.startedAt?.getTime() !== startedAt.getTime()) {
        return Promise.resolve(false);
      }
      row = {
        ...row,
        written: letter,
        status: CoverLetterStatus.READY,
        generatedAt: new Date(),
        version: 1,
      };
      return Promise.resolve(true);
    }),
    failWriting: jest.fn((_id: string, startedAt: Date) => {
      if (row.startedAt?.getTime() === startedAt.getTime()) {
        row = { ...row, status: CoverLetterStatus.FAILED };
      }
      return Promise.resolve();
    }),
  };
  const checks = {
    check: jest.fn().mockResolvedValue({
      numbersFound: [],
      numbersNotInResume: [],
      keywordsNotMentioned: [],
      experienceYears: null,
    }),
  };
  const views = new CoverLetterViewService(states as never, checks as never);
  const credits = {
    assertCanWrite: jest.fn().mockResolvedValue(undefined),
    recordWrite: jest.fn().mockResolvedValue(undefined),
  };
  const generator = { write: jest.fn().mockResolvedValue(writtenLetter()) };
  const service = new CoverLetterWritingService(
    states as never,
    views,
    credits as never,
    generator as never,
  );
  return { service, states, credits, generator, row: () => row };
}

describe('CoverLetterWritingService', () => {
  it('writes the letter, saves it ready and uses one credit', async () => {
    const t = setup(letterState());
    const view = await t.service.write(GENERATION_ID, userContext);
    expect(view.status).toBe(CoverLetterStatus.READY);
    expect(t.row().status).toBe(CoverLetterStatus.READY);
    expect(t.generator.write).toHaveBeenCalledWith(writingInput);
    expect(t.credits.recordWrite).toHaveBeenCalledTimes(1);
  });

  it('a double click writes and charges once; the second sees "writing"', async () => {
    const t = setup(letterState());
    let release: () => void = () => undefined;
    t.generator.write.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          release = () => resolve(writtenLetter());
        }),
    );
    const first = t.service.write(GENERATION_ID, userContext);
    await new Promise((resolve) => setImmediate(resolve));
    const second = await t.service.write(GENERATION_ID, userContext);
    expect(second).toMatchObject({ status: CoverLetterStatus.WRITING });
    release();
    await expect(first).resolves.toMatchObject({
      status: CoverLetterStatus.READY,
    });
    const third = await t.service.write(GENERATION_ID, userContext);
    expect(third.status).toBe(CoverLetterStatus.READY);
    expect(t.generator.write).toHaveBeenCalledTimes(1);
    expect(t.credits.recordWrite).toHaveBeenCalledTimes(1);
  });

  it('a failed write is marked failed and uses no credit', async () => {
    const t = setup(letterState());
    t.generator.write.mockRejectedValueOnce(new Error('Claude 500'));
    await expect(t.service.write(GENERATION_ID, userContext)).rejects.toThrow(
      'Claude 500',
    );
    expect(t.row().status).toBe(CoverLetterStatus.FAILED);
    expect(t.credits.recordWrite).not.toHaveBeenCalled();
  });

  it('a failed letter can be written again (one credit, on success)', async () => {
    const t = setup(
      letterState({ status: CoverLetterStatus.FAILED, startedAt: new Date() }),
    );
    const view = await t.service.write(GENERATION_ID, userContext);
    expect(view.status).toBe(CoverLetterStatus.READY);
    expect(t.credits.recordWrite).toHaveBeenCalledTimes(1);
  });

  it('a stale write (request died) can be retried; the late one is not saved or charged', async () => {
    const staleStart = new Date(
      Date.now() - COVER_LETTER_WRITING_STALE_MS - 1000,
    );
    const t = setup(
      letterState({ status: CoverLetterStatus.WRITING, startedAt: staleStart }),
    );
    const view = await t.service.write(GENERATION_ID, userContext);
    expect(view.status).toBe(CoverLetterStatus.READY);
    expect(t.credits.recordWrite).toHaveBeenCalledTimes(1);
    await expect(
      t.states.completeWriting(GENERATION_ID, staleStart, writtenLetter()),
    ).resolves.toBe(false);
  });

  it('a live write is not started again', async () => {
    const t = setup(
      letterState({ status: CoverLetterStatus.WRITING, startedAt: new Date() }),
    );
    const view = await t.service.write(GENERATION_ID, userContext);
    expect(view).toMatchObject({ status: CoverLetterStatus.WRITING });
    expect(t.credits.assertCanWrite).not.toHaveBeenCalled();
    expect(t.generator.write).not.toHaveBeenCalled();
  });

  it('a user at the limit still gets the letter they have (no check, no credit)', async () => {
    const t = setup(readyState());
    t.credits.assertCanWrite.mockRejectedValue(new ForbiddenException('limit'));
    const view = await t.service.write(GENERATION_ID, userContext);
    expect(view.status).toBe(CoverLetterStatus.READY);
    expect(t.credits.assertCanWrite).not.toHaveBeenCalled();
    expect(t.credits.recordWrite).not.toHaveBeenCalled();
  });

  it('a user at the limit cannot start a new letter; nothing is claimed', async () => {
    const t = setup(letterState());
    t.credits.assertCanWrite.mockRejectedValue(new ForbiddenException('limit'));
    await expect(t.service.write(GENERATION_ID, userContext)).rejects.toThrow(
      ForbiddenException,
    );
    expect(t.states.claimWriting).not.toHaveBeenCalled();
    expect(t.row().status).toBe(CoverLetterStatus.NONE);
  });

  it("another user's generation is 404 and nothing is written", async () => {
    const t = setup(letterState());
    await expect(
      t.service.write(GENERATION_ID, { ...userContext, userId: 'intruder' }),
    ).rejects.toMatchObject({ status: 404 });
    expect(t.generator.write).not.toHaveBeenCalled();
  });

  it('a generation without stored analysis asks to tailor again (400)', async () => {
    const t = setup(letterState());
    t.states.findWritingInput.mockResolvedValue(null);
    await expect(
      t.service.write(GENERATION_ID, userContext),
    ).rejects.toMatchObject({ status: 400 });
    expect(t.credits.assertCanWrite).not.toHaveBeenCalled();
  });
});
