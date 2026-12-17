import { CoverLetterEditingService } from './cover-letter-editing.service';
import { CoverLetterViewService } from './cover-letter-view.service';
import { CoverLetterStatus } from '../enums/cover-letter-status.enum';
import { ERROR_CODES } from '../../../../shared/constants/error-codes';
import {
  GENERATION_ID,
  USER_ID,
  letterState,
  readyState,
  writtenLetter,
} from '../__fixtures__/cover-letter-state.fixture';
import type {
  CoverLetterEdit,
  CoverLetterState,
} from '../interfaces/cover-letter-state.interface';

function setup(initial: CoverLetterState) {
  let row = { ...initial };
  const states = {
    findOwned: jest.fn((id: string, userId: string) =>
      Promise.resolve(
        id === GENERATION_ID && userId === USER_ID ? { ...row } : null,
      ),
    ),
    saveEdit: jest.fn(
      (
        _id: string,
        _user: string,
        edit: CoverLetterEdit,
        isEdited: boolean,
      ) => {
        if (row.version !== edit.expectedVersion) return Promise.resolve(false);
        row = {
          ...row,
          edited: isEdited ? edit.content : null,
          editedAt: isEdited ? new Date() : null,
          version: row.version + 1,
        };
        return Promise.resolve(true);
      },
    ),
  };
  const checks = {
    check: jest.fn().mockResolvedValue({
      numbersFound: [{ text: '55%', kind: 'figure', inResume: false }],
      numbersNotInResume: ['55%'],
      keywordsNotMentioned: [],
      experienceYears: 5,
    }),
  };
  const views = new CoverLetterViewService(states as never, checks as never);
  const service = new CoverLetterEditingService(states as never, views);
  return { service, views, states, checks, row: () => row };
}

describe('CoverLetterEditingService', () => {
  it('saves an edit: new version, edited paragraphs, recounted words, checks', async () => {
    const t = setup(readyState());
    const view = await t.service.edit(
      GENERATION_ID,
      USER_ID,
      { opening: 'I cut latency by 55% in one quarter.' },
      1,
    );
    expect(view).toMatchObject({
      status: CoverLetterStatus.READY,
      version: 2,
      isEdited: true,
      editedParagraphs: ['opening'],
      original: writtenLetter().coverLetter,
      checks: { numbersNotInResume: ['55%'] },
    });
    expect(view.coverLetter.opening).toBe(
      'I cut latency by 55% in one quarter.',
    );
    expect(view.metadata.wordCount).toBe(19);
    expect(view.editedAt).toBeInstanceOf(Date);
    expect(t.checks.check).toHaveBeenCalledWith(
      GENERATION_ID,
      USER_ID,
      view.coverLetter,
    );
  });

  it('a stale version gets 409 with the current version and letter', async () => {
    const t = setup(readyState({ version: 3 }));
    await expect(
      t.service.edit(GENERATION_ID, USER_ID, { closing: 'Bye.' }, 2),
    ).rejects.toMatchObject({
      status: 409,
      response: {
        errorCode: ERROR_CODES.COVER_LETTER_VERSION_CONFLICT,
        details: expect.objectContaining({ currentVersion: 3 }),
      },
    });
    expect(t.states.saveEdit).not.toHaveBeenCalled();
  });

  it('two saves of the same version: the second gets 409 (lost race)', async () => {
    const t = setup(readyState());
    t.states.saveEdit.mockImplementationOnce(() => Promise.resolve(false));
    await expect(
      t.service.edit(GENERATION_ID, USER_ID, { closing: 'Bye.' }, 1),
    ).rejects.toMatchObject({ status: 409 });
  });

  it('sending the original text back undoes the edit', async () => {
    const original = writtenLetter().coverLetter;
    const t = setup(
      readyState({
        version: 2,
        edited: { ...original, opening: 'Edited.' },
        editedAt: new Date(),
      }),
    );
    const view = await t.service.edit(
      GENERATION_ID,
      USER_ID,
      { opening: original.opening },
      2,
    );
    expect(view).toMatchObject({
      isEdited: false,
      editedParagraphs: [],
      editedAt: null,
      version: 3,
    });
    expect(t.row().edited).toBeNull();
  });

  it('no letter yet is 404; another user is 404', async () => {
    await expect(
      setup(letterState()).service.edit(GENERATION_ID, USER_ID, {}, 1),
    ).rejects.toMatchObject({ status: 404 });
    await expect(
      setup(readyState()).service.edit(GENERATION_ID, 'intruder', {}, 1),
    ).rejects.toMatchObject({ status: 404 });
  });
});

describe('CoverLetterViewService', () => {
  const view = (state: CoverLetterState) => setup(state);

  it('ready: current, original, version, checks', async () => {
    const result = await view(readyState()).views.getView(
      GENERATION_ID,
      USER_ID,
    );
    expect(result).toMatchObject({
      status: CoverLetterStatus.READY,
      isEdited: false,
      version: 1,
      generatedAt: new Date('2026-12-01T10:00:00Z'),
    });
  });

  it('writing: {status, startedAt}; stale writing reads as failed', async () => {
    const startedAt = new Date();
    await expect(
      view(
        letterState({ status: CoverLetterStatus.WRITING, startedAt }),
      ).views.getView(GENERATION_ID, USER_ID),
    ).resolves.toEqual({
      status: CoverLetterStatus.WRITING,
      generationId: GENERATION_ID,
      startedAt,
    });
    const old = new Date(Date.now() - 6 * 60 * 1000);
    await expect(
      view(
        letterState({ status: CoverLetterStatus.WRITING, startedAt: old }),
      ).views.getView(GENERATION_ID, USER_ID),
    ).resolves.toMatchObject({ status: CoverLetterStatus.FAILED });
  });

  it('none is 404', async () => {
    await expect(
      view(letterState()).views.getView(GENERATION_ID, USER_ID),
    ).rejects.toMatchObject({ status: 404 });
  });
});
