/**
 * Live-Postgres checks for past resumes and restore pairing. Opt-in: runs
 * only with `PAST_RESUMES_LIVE_PG=1` against a migrated throwaway Postgres
 * (`LIVE_PG_URL`, default localhost:5433/ats_fit); skipped otherwise so the
 * default `jest` run needs no database.
 */
import { DataSource } from 'typeorm';
import { randomUUID } from 'crypto';
import { ExtractedResumeContent } from '../../../database/entities/extracted-resume-content.entity';
import { Resume } from '../../../database/entities/resume.entity';
import { TailoringQuestion } from '../../../database/entities/tailoring-session.entity';
import { ResumeReplacementAuditRepository } from './resume-replacement-audit.repository';
import { PastResumeRepository } from './past-resume.repository';
import { RestoreArchivedResumeService } from '../services/restore-archived-resume.service';

const describeLive =
  process.env.PAST_RESUMES_LIVE_PG === '1' ? describe : describe.skip;

describeLive('Past resumes and restore (integration, live Postgres)', () => {
  let dataSource: DataSource;
  let repository: PastResumeRepository;
  const owner = randomUUID();
  const stranger = randomUUID();
  const queueMessageId = randomUUID();
  const hoursAgo = (h: number): Date => new Date(Date.now() - h * 3600_000);
  const file = { old: randomUUID(), current: randomUUID() };
  const extract = { old: randomUUID(), current: randomUUID() };
  const longAgo = new Date(0);

  /** Plain SQL insert by column name (jsonb values as JSON). */
  const insert = (table: string, row: Record<string, unknown>) => {
    const columns = Object.keys(row);
    const values = Object.values(row).map((value) =>
      value !== null && typeof value === 'object' && !(value instanceof Date)
        ? JSON.stringify(value)
        : value,
    );
    const names = columns.map((column) => `"${column}"`).join(', ');
    const params = columns.map((_, index) => `$${index + 1}`).join(', ');
    return dataSource.query(
      `INSERT INTO "${table}" (${names}) VALUES (${params})`,
      values,
    );
  };

  /** State right after a replace: old file + extract archived, new active. */
  const seedReplacedResume = async () => {
    const archivedAt = hoursAgo(1);
    for (const [id, name, isActive] of [
      [file.old, 'old.pdf', false],
      [file.current, 'current.pdf', true],
    ] as const) {
      await insert('user_resumes', {
        id,
        fileName: name,
        fileSize: 1000,
        mimeType: 'application/pdf',
        s3Url: `https://bucket/${id}`,
        isActive,
        archived_at: isActive ? null : archivedAt,
        user_id: owner,
      });
    }
    for (const [id, resumeId, isActive] of [
      [extract.old, file.old, false],
      [extract.current, file.current, true],
    ] as const) {
      await insert('extracted_resume_contents', {
        id,
        user_id: owner,
        queue_message_id: queueMessageId,
        resume_id: resumeId,
        original_file_name: 'cv.pdf',
        file_size: 1000,
        file_hash: randomUUID(),
        extracted_text: 'RAW',
        structured_content: { title: id },
        is_active: isActive,
        archived_at: isActive ? null : archivedAt,
      });
    }
    for (const [order, answered] of [
      [0, true],
      [1, false],
    ] as const) {
      await insert('tailoring_questions', {
        user_id: owner,
        extracted_resume_content_id: extract.old,
        work_experience_index: 0,
        bullet_point_index: order,
        original_bullet_point: 'b',
        question_text: `Q${order}`,
        question_category: 'impact',
        user_response: answered ? `A${order}` : null,
        is_answered: answered,
        order_index: order,
      });
    }
  };

  beforeAll(async () => {
    dataSource = new DataSource({
      type: 'postgres',
      url:
        process.env.LIVE_PG_URL ?? 'postgres://postgres@localhost:5433/ats_fit',
      entities: [__dirname + '/../../../database/entities/*.entity.{js,ts}'],
    });
    await dataSource.initialize();
    repository = new PastResumeRepository(
      dataSource.getRepository(ExtractedResumeContent),
      dataSource.getRepository(Resume),
      dataSource.getRepository(TailoringQuestion),
    );
    for (const id of [owner, stranger]) {
      await insert('users', {
        id,
        email: `${id}@example.test`,
        full_name: 'T',
        password: 'x',
      });
    }
    await insert('queue_messages', {
      id: queueMessageId,
      queue_name: 'resume_processing',
      job_type: 'extract_resume_content',
      payload: {},
    });
    await seedReplacedResume();
  });

  afterAll(async () => {
    await dataSource.query('DELETE FROM users WHERE id IN ($1, $2)', [
      owner,
      stranger,
    ]);
    await dataSource.query('DELETE FROM queue_messages WHERE id = $1', [
      queueMessageId,
    ]);
    await dataSource.destroy();
  });

  it('lists only the archived extracts of the user, with grouped question counts', async () => {
    const mine = await repository.findArchivedExtracts(owner, longAgo);
    const theirs = await repository.findArchivedExtracts(stranger, longAgo);

    expect(mine.map((row) => row.id)).toEqual([extract.old]);
    expect(theirs).toEqual([]);
    expect(
      await repository.countQuestionsByExtract(owner, [extract.old]),
    ).toEqual(new Map([[extract.old, { answered: 1, total: 2 }]]));
  });

  it('finds no preview for another user or for the active extract', async () => {
    expect(
      await repository.findArchivedExtractContent(
        stranger,
        extract.old,
        longAgo,
      ),
    ).toBeNull();
    expect(
      await repository.findArchivedExtractContent(
        owner,
        extract.current,
        longAgo,
      ),
    ).toBeNull();
    expect(await repository.findAnsweredQuestions(owner, extract.old)).toEqual([
      { questionText: 'Q0', answer: 'A0' },
    ]);
  });

  it('restoring after a replace makes the old file and the old extract active together', async () => {
    const restore = new RestoreArchivedResumeService(dataSource, {
      recordAttempt: jest.fn().mockResolvedValue({}),
    } as unknown as ResumeReplacementAuditRepository);

    await restore.execute(owner, extract.old);

    const [activeExtract] = await dataSource.query<{ resume_id: string }[]>(
      'SELECT resume_id FROM extracted_resume_contents WHERE user_id = $1 AND is_active',
      [owner],
    );
    const activeFiles = await dataSource.query<{ id: string }[]>(
      'SELECT id FROM user_resumes WHERE user_id = $1 AND "isActive"',
      [owner],
    );
    expect(activeExtract.resume_id).toBe(file.old);
    expect(activeFiles).toEqual([{ id: file.old }]);
  });
});
