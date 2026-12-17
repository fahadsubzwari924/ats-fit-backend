/**
 * Live-Postgres checks for the SQL behind `GET /jobs`. Opt-in: runs only
 * with `JOBS_LIST_LIVE_PG=1` against the migrated throwaway Postgres on
 * localhost:5433 (same setup as `subscription.service.spec.ts`); skipped
 * otherwise so the default `jest` run needs no database.
 */
import { DataSource } from 'typeorm';
import { randomUUID } from 'crypto';
import { JobApplication } from '../../../database/entities/job-application.entity';
import { ResumeGeneration } from '../../../database/entities/resume-generations.entity';
import { JobListRepository } from './job-list.repository';

const describeLive =
  process.env.JOBS_LIST_LIVE_PG === '1' ? describe : describe.skip;

describeLive('JobListRepository (integration, live Postgres)', () => {
  let dataSource: DataSource;
  let repository: JobListRepository;
  const userA = randomUUID();
  const userB = randomUUID();
  const now = new Date();
  const hours = (offset: number): Date =>
    new Date(now.getTime() + offset * 3600 * 1000);
  const jobId = {
    saved: randomUUID(),
    interviewing: randomUUID(),
    archived: randomUUID(),
    otherUser: randomUUID(),
  };
  const generationA = randomUUID();
  const generationB = randomUUID();

  const insert = (table: string, row: Record<string, unknown>) =>
    dataSource.createQueryBuilder().insert().into(table).values(row).execute();

  beforeAll(async () => {
    dataSource = new DataSource({
      type: 'postgres',
      host: 'localhost',
      port: 5433,
      username: 'postgres',
      password: 'Jumpshare__1',
      database: 'ats_fit',
      entities: [__dirname + '/../../../database/entities/*.entity.{js,ts}'],
    });
    await dataSource.initialize();
    repository = new JobListRepository(
      dataSource.getRepository(JobApplication),
      dataSource.getRepository(ResumeGeneration),
      dataSource,
    );
    for (const [id, email] of [
      [userA, `${userA}@example.test`],
      [userB, `${userB}@example.test`],
    ]) {
      await insert('users', { id, email, full_name: 'T', password: 'x' });
    }
    const job = (id: string, user: string, extra: Record<string, unknown>) =>
      insert('job_applications', {
        id,
        user_id: user,
        company_name: 'Co',
        job_position: 'Role',
        application_source: 'job_page',
        ...extra,
      });
    await job(jobId.saved, userA, { status: 'wishlist' });
    await job(jobId.interviewing, userA, { status: 'screening' });
    await job(jobId.archived, userA, { status: 'applied', archived_at: now });
    await job(jobId.otherUser, userB, { status: 'wishlist' });
    const generation = (id: string, user: string, job: string) =>
      insert('resume_generations', {
        id,
        user_id: user,
        file_path: 'f',
        original_content: 'BIG',
        tailored_content: {},
        matchScoreAfter: 77.6,
        cover_letter: { body: 'x' },
        job_application_id: job,
      });
    await generation(generationA, userA, jobId.saved);
    await generation(generationB, userB, jobId.otherUser);
    await dataSource.query(
      `UPDATE job_applications SET resume_generation_id = $1 WHERE id = $2`,
      [generationA, jobId.saved],
    );
    const interview = (stage: string, outcome: string, at: Date) =>
      insert('job_application_interviews', {
        job_application_id: jobId.interviewing,
        stage,
        outcome,
        scheduled_at: at,
      });
    await interview('technical', 'pending', hours(24));
    await interview('final', 'pending', hours(48));
    await interview('hr_screen', 'cancelled', hours(2));
    await interview('recruiter_screen', 'passed', hours(-48));
    const runId = randomUUID();
    await insert('batch_tailoring_runs', {
      id: runId,
      user_id: userA,
      total_jobs: 1,
      status: 'processing',
    });
    await insert('batch_tailoring_jobs', {
      batch_id: runId,
      job_index: 0,
      job_position: 'Role',
      company_name: 'Co',
      job_description: 'JD',
      state: 'optimizing',
      job_application_id: jobId.saved,
    });
  });

  afterAll(async () => {
    await dataSource.query(
      `UPDATE job_applications SET resume_generation_id = NULL WHERE user_id IN ($1, $2)`,
      [userA, userB],
    );
    await dataSource.query(
      `DELETE FROM batch_tailoring_runs WHERE user_id = $1`,
      [userA],
    );
    await dataSource.query(
      `DELETE FROM resume_generations WHERE user_id IN ($1, $2)`,
      [userA, userB],
    );
    await dataSource.query(
      `DELETE FROM job_applications WHERE user_id IN ($1, $2)`,
      [userA, userB],
    );
    await dataSource.query(`DELETE FROM users WHERE id IN ($1, $2)`, [
      userA,
      userB,
    ]);
    await dataSource.destroy();
  });

  it("loads only the user's jobs, archived only on request, with the generation", async () => {
    const visible = await repository.findJobRows(userA, {
      includeArchived: false,
    });
    expect(visible.map((row) => row.id).sort()).toEqual(
      [jobId.saved, jobId.interviewing].sort(),
    );
    const saved = visible.find((row) => row.id === jobId.saved);
    expect(saved).toMatchObject({
      generationId: generationA,
      matchScoreAfter: 77.6,
      hasCoverLetter: true,
    });
    const all = await repository.findJobRows(userA, { includeArchived: true });
    expect(all).toHaveLength(3);
  });

  it('picks the next upcoming and last past interview, skipping cancelled', async () => {
    const summaries = await repository.findInterviewSummaries(
      userA,
      { includeArchived: false },
      now,
    );
    const summary = summaries.get(jobId.interviewing);
    expect(summary?.next?.stage).toBe('technical');
    expect(summary?.last).toMatchObject({
      stage: 'recruiter_screen',
      outcome: 'passed',
    });
  });

  it('finds in-progress batch runs for the user only', async () => {
    const runs = await repository.findActiveRuns(userA, {
      includeArchived: false,
    });
    expect(runs.get(jobId.saved)?.state).toBe('optimizing');
    const otherRuns = await repository.findActiveRuns(userB, {
      includeArchived: false,
    });
    expect(otherRuns.size).toBe(0);
  });

  it("finds a generation's job only for its owner", async () => {
    expect(await repository.findJobIdByGeneration(userA, generationA)).toBe(
      jobId.saved,
    );
    expect(await repository.findJobIdByGeneration(userA, generationB)).toBe(
      null,
    );
  });
});
