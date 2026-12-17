import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { JobApplication } from '../../../database/entities/job-application.entity';
import { JobApplicationEvent } from '../../../database/entities/job-application-event.entity';
import { NotFoundException } from '../../../shared/exceptions/custom-http-exceptions';
import { ERROR_CODES } from '../../../shared/constants/error-codes';
import { findOwnedJobOrThrow } from '../utils/find-owned-job';
import { buildUpdateEvent } from '../utils/job-timeline-events.builder';
import { EVENT_NOT_FOUND_MESSAGE } from '../constants/application-tracker.constants';
import type { IJobTimelineEvent } from '../interfaces/job-timeline.interface';
import type { CreateJobApplicationEventDto } from '../dtos/job-application-timeline.dto';

/** "Add an update" (Q14): the user's own dated events on a job. */
@Injectable()
export class JobApplicationEventService {
  constructor(
    @InjectRepository(JobApplicationEvent)
    private readonly eventRepository: Repository<JobApplicationEvent>,
    @InjectRepository(JobApplication)
    private readonly jobApplicationRepository: Repository<JobApplication>,
  ) {}

  async addEvent(
    jobApplicationId: string,
    userId: string,
    input: CreateJobApplicationEventDto,
  ): Promise<IJobTimelineEvent> {
    await findOwnedJobOrThrow(
      this.jobApplicationRepository,
      jobApplicationId,
      userId,
    );
    const saved = await this.eventRepository.save(
      this.eventRepository.create({
        job_application_id: jobApplicationId,
        user_id: userId,
        title: input.title,
        note: input.note || null,
        occurred_at: new Date(input.occurred_at),
      }),
    );
    return buildUpdateEvent(saved);
  }

  async deleteEvent(
    jobApplicationId: string,
    eventId: string,
    userId: string,
  ): Promise<void> {
    await findOwnedJobOrThrow(
      this.jobApplicationRepository,
      jobApplicationId,
      userId,
    );
    const event = await this.eventRepository.findOne({
      where: {
        id: eventId,
        job_application_id: jobApplicationId,
        user_id: userId,
      },
    });
    if (!event) {
      throw new NotFoundException(
        EVENT_NOT_FOUND_MESSAGE,
        ERROR_CODES.NOT_FOUND,
      );
    }
    await this.eventRepository.delete({ id: event.id });
  }
}
