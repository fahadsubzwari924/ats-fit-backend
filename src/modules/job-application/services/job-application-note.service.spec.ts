import { Repository } from 'typeorm';
import { JobApplication } from '../../../database/entities/job-application.entity';
import { JobApplicationNote } from '../../../database/entities/job-application-note.entity';
import { JobApplicationNoteService } from './job-application-note.service';

describe('JobApplicationNoteService', () => {
  const owner = 'owner-1';
  const stranger = 'stranger-1';
  const jobId = 'job-1';
  let notes: JobApplicationNote[];
  let noteRepository: Record<string, jest.Mock>;
  let service: JobApplicationNoteService;
  let clock = 0;

  const matches = (
    note: JobApplicationNote,
    where: Partial<JobApplicationNote>,
  ) =>
    Object.entries(where).every(
      ([key, value]) => note[key as keyof JobApplicationNote] === value,
    );

  beforeEach(() => {
    notes = [];
    clock = Date.parse('2026-12-01T00:00:00Z');
    noteRepository = {
      find: jest.fn(({ where }: { where: Partial<JobApplicationNote> }) =>
        Promise.resolve(
          notes
            .filter((note) => matches(note, where))
            .sort((a, b) => b.created_at.getTime() - a.created_at.getTime()),
        ),
      ),
      findOne: jest.fn(({ where }: { where: Partial<JobApplicationNote> }) =>
        Promise.resolve(notes.find((note) => matches(note, where)) ?? null),
      ),
      create: jest.fn((row: Partial<JobApplicationNote>) => row),
      save: jest.fn((row: JobApplicationNote) => {
        if (!row.id) {
          clock += 1000;
          Object.assign(row, {
            id: `n${notes.length + 1}`,
            created_at: new Date(clock),
            updated_at: new Date(clock),
          });
          notes.push(row);
        }
        return Promise.resolve(row);
      }),
      delete: jest.fn(({ id }: { id: string }) => {
        notes = notes.filter((note) => note.id !== id);
        return Promise.resolve({ affected: 1 });
      }),
      createQueryBuilder: jest.fn(() => {
        const builder = {
          distinctOn: () => builder,
          select: () => builder,
          where: () => builder,
          orderBy: () => builder,
          addOrderBy: () => builder,
          getMany: () =>
            Promise.resolve(
              notes.length
                ? [
                    [...notes].sort(
                      (a, b) => b.created_at.getTime() - a.created_at.getTime(),
                    )[0],
                  ]
                : [],
            ),
        };
        return builder;
      }),
    };
    const jobRepository = {
      findOne: jest.fn(({ where }: { where: { user_id: string } }) =>
        Promise.resolve(
          where.user_id === owner ? { id: jobId, user_id: owner } : null,
        ),
      ),
    };
    service = new JobApplicationNoteService(
      noteRepository as unknown as Repository<JobApplicationNote>,
      jobRepository as unknown as Repository<JobApplication>,
    );
  });

  it('adds, lists newest first, edits and deletes notes', async () => {
    const first = await service.addNote(jobId, owner, 'Recruiter is Sam');
    const second = await service.addNote(jobId, owner, 'Prep system design');
    expect(first).toMatchObject({
      jobApplicationId: jobId,
      body: 'Recruiter is Sam',
    });

    const list = await service.listNotes(jobId, owner);
    expect(list.total).toBe(2);
    expect(list.items.map((note) => note.id)).toEqual([second.id, first.id]);

    const edited = await service.updateNote(
      jobId,
      first.id,
      owner,
      'Recruiter: Sam K.',
    );
    expect(edited.body).toBe('Recruiter: Sam K.');
    expect(edited.createdAt).toEqual(first.createdAt);

    await service.deleteNote(jobId, second.id, owner);
    expect((await service.listNotes(jobId, owner)).total).toBe(1);
  });

  it("hides another user's job and notes (404)", async () => {
    const note = await service.addNote(jobId, owner, 'mine');
    await expect(service.listNotes(jobId, stranger)).rejects.toMatchObject({
      status: 404,
    });
    await expect(service.addNote(jobId, stranger, 'x')).rejects.toMatchObject({
      status: 404,
    });
    await expect(
      service.updateNote(jobId, note.id, stranger, 'x'),
    ).rejects.toMatchObject({ status: 404 });
    await expect(
      service.deleteNote(jobId, note.id, stranger),
    ).rejects.toMatchObject({
      status: 404,
    });
    await expect(
      service.updateNote(jobId, 'missing', owner, 'x'),
    ).rejects.toMatchObject({ status: 404 });
  });

  describe('recordLegacyNotesField (old PUT/POST notes)', () => {
    it('adds changed text as a new note and skips unchanged or blank text', async () => {
      await service.recordLegacyNotesField(jobId, owner, '  first  ');
      await service.recordLegacyNotesField(jobId, owner, 'first');
      await service.recordLegacyNotesField(jobId, owner, '   ');
      await service.recordLegacyNotesField(jobId, owner, undefined);
      expect(notes.map((note) => note.body)).toEqual(['first']);

      await service.recordLegacyNotesField(jobId, owner, 'second');
      expect(notes.map((note) => note.body)).toEqual(['first', 'second']);
    });
  });

  it('findLatestBodies maps each job to its newest note', async () => {
    await service.addNote(jobId, owner, 'old');
    await service.addNote(jobId, owner, 'new');
    expect(await service.findLatestBodies([jobId])).toEqual(
      new Map([[jobId, 'new']]),
    );
    expect(await service.findLatestBodies([])).toEqual(new Map());
  });
});
