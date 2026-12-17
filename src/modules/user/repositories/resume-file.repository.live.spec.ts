/**
 * Live-Postgres checks that resume file lookups for downloads are scoped to
 * the user and follow the Past resumes visibility rules. Opt-in: runs only
 * with `PAST_RESUMES_LIVE_PG=1` against a migrated throwaway Postgres
 * (`LIVE_PG_URL`, default localhost:5433/ats_fit); skipped otherwise.
 */
import { DataSource } from 'typeorm';
import { randomUUID } from 'crypto';
import { ExtractedResumeContent } from '../../../database/entities/extracted-resume-content.entity';
import { Resume } from '../../../database/entities/resume.entity';
import { ResumeFileRepository } from './resume-file.repository';

const describeLive =
  process.env.PAST_RESUMES_LIVE_PG === '1' ? describe : describe.skip;

describeLive('ResumeFileRepository (integration, live Postgres)', () => {
  let dataSource: DataSource;
  let repository: ResumeFileRepository;
  const owner = randomUUID();
  const stranger = randomUUID();
  const queueMessageId = randomUUID();
  const daysAgo = (d: number): Date => new Date(Date.now() - d * 86_400_000);
  const retentionCutoff = daysAgo(90);
  const file = { active: randomUUID(), archived: randomUUID() };
  const extract = {
    active: randomUUID(),
    archived: randomUUID(),
    expired: randomUUID(),
    unlinked: randomUUID(),
  };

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

  const insertExtract = (
    id: string,
    resumeId: string | null,
    archivedAt: Date | null,
  ) =>
    insert('extracted_resume_contents', {
      id,
      user_id: owner,
      queue_message_id: queueMessageId,
      resume_id: resumeId,
      original_file_name: 'cv.pdf',
      file_size: 1000,
      file_hash: randomUUID(),
      extracted_text: 'RAW',
      structured_content: {},
      is_active: archivedAt === null,
      archived_at: archivedAt,
    });

  beforeAll(async () => {
    dataSource = new DataSource({
      type: 'postgres',
      url:
        process.env.LIVE_PG_URL ?? 'postgres://postgres@localhost:5433/ats_fit',
      entities: [__dirname + '/../../../database/entities/*.entity.{js,ts}'],
    });
    await dataSource.initialize();
    repository = new ResumeFileRepository(
      dataSource.getRepository(ExtractedResumeContent),
      dataSource.getRepository(Resume),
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
    for (const [id, name, archivedAt] of [
      [file.active, 'current.pdf', null],
      [file.archived, 'old.pdf', daysAgo(10)],
    ] as const) {
      await insert('user_resumes', {
        id,
        fileName: name,
        fileSize: 1000,
        mimeType: 'application/pdf',
        s3Url: `https://bucket.s3.us-east-1.amazonaws.com/${id}`,
        isActive: archivedAt === null,
        archived_at: archivedAt,
        user_id: owner,
      });
    }
    await insertExtract(extract.active, file.active, null);
    await insertExtract(extract.archived, file.archived, daysAgo(10));
    await insertExtract(extract.expired, file.archived, daysAgo(91));
    await insertExtract(extract.unlinked, null, daysAgo(5));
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

  it('finds the active file of the user only', async () => {
    expect(await repository.findActiveFile(owner)).toEqual({
      id: file.active,
      fileName: 'current.pdf',
      s3Url: `https://bucket.s3.us-east-1.amazonaws.com/${file.active}`,
    });
    expect(await repository.findActiveFile(stranger)).toBeNull();
  });

  it('finds an archived extract of the user within retention', async () => {
    expect(
      await repository.findArchivedExtract(
        owner,
        extract.archived,
        retentionCutoff,
      ),
    ).toMatchObject({ id: extract.archived, resumeId: file.archived });
    expect(
      await repository.findArchivedExtract(
        owner,
        extract.unlinked,
        retentionCutoff,
      ),
    ).toMatchObject({ id: extract.unlinked, resumeId: null });
  });

  it.each([
    ['the active extract', () => extract.active, () => owner],
    ['an extract past 90 days', () => extract.expired, () => owner],
    ["another user's extract", () => extract.archived, () => stranger],
  ])('does not find %s', async (_, extractId, userId) => {
    expect(
      await repository.findArchivedExtract(
        userId(),
        extractId(),
        retentionCutoff,
      ),
    ).toBeNull();
  });

  it('finds a linked file only for its owner', async () => {
    expect(await repository.findFile(owner, file.archived)).toMatchObject({
      fileName: 'old.pdf',
    });
    expect(await repository.findFile(stranger, file.archived)).toBeNull();
  });
});
