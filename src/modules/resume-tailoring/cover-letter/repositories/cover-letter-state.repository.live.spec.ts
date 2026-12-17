/**
 * Live-Postgres checks for the conditional UPDATEs behind the letter state.
 * Opt-in: runs only with `COVER_LETTER_LIVE_PG=1` against a migrated
 * throwaway Postgres (`COVER_LETTER_LIVE_PG_PORT`, default 5442, user
 * postgres, trust auth, db ats_fit); skipped otherwise.
 */
import { DataSource } from 'typeorm';
import { randomUUID } from 'crypto';
import { ResumeGeneration } from '../../../../database/entities/resume-generations.entity';
import { CoverLetterStatus } from '../enums/cover-letter-status.enum';
import { writtenLetter } from '../__fixtures__/cover-letter-state.fixture';
import { CoverLetterStateRepository } from './cover-letter-state.repository';

const describeLive =
  process.env.COVER_LETTER_LIVE_PG === '1' ? describe : describe.skip;

describeLive('CoverLetterStateRepository (live Postgres)', () => {
  let dataSource: DataSource;
  let repository: CoverLetterStateRepository;
  const userId = randomUUID();
  const minutesAgo = (minutes: number): Date =>
    new Date(Date.now() - minutes * 60 * 1000);

  const newGeneration = async (): Promise<string> => {
    const id = randomUUID();
    await dataSource
      .createQueryBuilder()
      .insert()
      .into('resume_generations')
      .values({
        id,
        user_id: userId,
        file_path: 'f',
        original_content: 'text',
        tailored_content: {},
      })
      .execute();
    return id;
  };

  beforeAll(async () => {
    dataSource = new DataSource({
      type: 'postgres',
      host: 'localhost',
      port: Number(process.env.COVER_LETTER_LIVE_PG_PORT ?? 5442),
      username: 'postgres',
      database: 'ats_fit',
      entities: [__dirname + '/../../../../database/entities/*.entity.{js,ts}'],
    });
    await dataSource.initialize();
    repository = new CoverLetterStateRepository(
      dataSource.getRepository(ResumeGeneration),
    );
    await dataSource.query(
      `INSERT INTO users (id, email, full_name, password) VALUES ($1, $2, 'T', 'x')`,
      [userId, `${userId}@example.test`],
    );
  });

  afterAll(async () => {
    await dataSource.query(
      `DELETE FROM resume_generations WHERE user_id = $1`,
      [userId],
    );
    await dataSource.query(`DELETE FROM users WHERE id = $1`, [userId]);
    await dataSource.destroy();
  });

  it('ten simultaneous claims: exactly one wins', async () => {
    const id = await newGeneration();
    const claims = await Promise.all(
      Array.from({ length: 10 }, () =>
        repository.claimWriting(id, userId, new Date(), minutesAgo(5)),
      ),
    );
    expect(claims.filter(Boolean)).toHaveLength(1);
    expect((await repository.findOwned(id, userId))?.status).toBe(
      CoverLetterStatus.WRITING,
    );
  });

  it('a stale claim can be taken over; the old write then cannot save', async () => {
    const id = await newGeneration();
    const oldStart = minutesAgo(10);
    expect(
      await repository.claimWriting(id, userId, oldStart, minutesAgo(15)),
    ).toBe(true);
    const newStart = new Date();
    expect(
      await repository.claimWriting(id, userId, newStart, minutesAgo(5)),
    ).toBe(true);
    expect(
      await repository.completeWriting(id, oldStart, writtenLetter()),
    ).toBe(false);
    expect(
      await repository.completeWriting(id, newStart, writtenLetter()),
    ).toBe(true);
    const state = await repository.findOwned(id, userId);
    expect(state).toMatchObject({
      status: CoverLetterStatus.READY,
      version: 1,
      written: writtenLetter(),
    });
    expect(state?.generatedAt).toBeInstanceOf(Date);
    expect(
      await repository.claimWriting(id, userId, new Date(), new Date()),
    ).toBe(false);
  });

  it('a failed write is marked failed only by its own claim', async () => {
    const id = await newGeneration();
    const start = new Date();
    await repository.claimWriting(id, userId, start, minutesAgo(5));
    await repository.failWriting(id, minutesAgo(1));
    expect((await repository.findOwned(id, userId))?.status).toBe(
      CoverLetterStatus.WRITING,
    );
    await repository.failWriting(id, start);
    expect((await repository.findOwned(id, userId))?.status).toBe(
      CoverLetterStatus.FAILED,
    );
  });

  it('edits need the current version; downloads are recorded once', async () => {
    const id = await newGeneration();
    const start = new Date();
    await repository.claimWriting(id, userId, start, minutesAgo(5));
    await repository.completeWriting(id, start, writtenLetter());
    const content = { ...writtenLetter().coverLetter, opening: 'Edited.' };
    const edit = (expectedVersion: number) =>
      repository.saveEdit(id, userId, { content, expectedVersion }, true);
    expect(await Promise.all([edit(1), edit(1)])).toEqual(
      expect.arrayContaining([true, false]),
    );
    expect(await edit(1)).toBe(false);
    const state = await repository.findOwned(id, userId);
    expect(state).toMatchObject({ version: 2, edited: content });
    expect(await repository.findOwned(id, randomUUID())).toBeNull();

    await repository.markDownloaded(id, userId);
    const first = (await repository.findOwned(id, userId))?.downloadedAt;
    await repository.markDownloaded(id, userId);
    expect((await repository.findOwned(id, userId))?.downloadedAt).toEqual(
      first,
    );
  });

  it('the status column only takes known values', async () => {
    const id = await newGeneration();
    await expect(
      dataSource.query(
        `UPDATE resume_generations SET cover_letter_status = 'sent' WHERE id = $1`,
        [id],
      ),
    ).rejects.toThrow(/CHK_resume_generations_cover_letter_status/);
  });
});
