import { Repository } from 'typeorm';
import { JobApplication } from '../../../database/entities/job-application.entity';
import { JobApplicationEvent } from '../../../database/entities/job-application-event.entity';
import { JobTimelineEventKind } from '../enums/job-timeline-event-kind.enum';
import { JobApplicationEventService } from './job-application-event.service';

describe('JobApplicationEventService', () => {
  const owner = 'owner-1';
  let eventRepository: Record<string, jest.Mock>;
  let service: JobApplicationEventService;

  beforeEach(() => {
    eventRepository = {
      create: jest.fn((row: Partial<JobApplicationEvent>) => row),
      save: jest.fn((row: JobApplicationEvent) =>
        Promise.resolve({ ...row, id: 'e1' }),
      ),
      findOne: jest.fn(({ where }: { where: { user_id: string } }) =>
        Promise.resolve(where.user_id === owner ? { id: 'e1' } : null),
      ),
      delete: jest.fn(() => Promise.resolve({ affected: 1 })),
    };
    const jobRepository = {
      findOne: jest.fn(({ where }: { where: { user_id: string } }) =>
        Promise.resolve(where.user_id === owner ? { id: 'job-1' } : null),
      ),
    };
    service = new JobApplicationEventService(
      eventRepository as unknown as Repository<JobApplicationEvent>,
      jobRepository as unknown as Repository<JobApplication>,
    );
  });

  it('adds an update and returns it as a timeline event', async () => {
    const event = await service.addEvent('job-1', owner, {
      title: 'Recruiter called',
      occurred_at: '2026-12-02T12:00:00.000Z',
      note: 'Next round next week',
    });
    expect(event).toEqual({
      id: 'update:e1',
      kind: JobTimelineEventKind.UPDATE,
      occurredAt: new Date('2026-12-02T12:00:00.000Z'),
      title: 'Recruiter called',
      detail: 'Next round next week',
      refs: { eventId: 'e1' },
    });
  });

  it("refuses another user's job and update (404)", async () => {
    await expect(
      service.addEvent('job-1', 'stranger', {
        title: 'x',
        occurred_at: '2026-12-02T12:00:00.000Z',
      }),
    ).rejects.toMatchObject({ status: 404 });
    await expect(
      service.deleteEvent('job-1', 'e1', 'stranger'),
    ).rejects.toMatchObject({ status: 404 });
    expect(eventRepository.delete).not.toHaveBeenCalled();
  });

  it('deletes an update', async () => {
    await service.deleteEvent('job-1', 'e1', owner);
    expect(eventRepository.delete).toHaveBeenCalledWith({ id: 'e1' });
  });
});
