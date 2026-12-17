import { Injectable } from '@nestjs/common';
import type { JobApplication } from '../../../database/entities/job-application.entity';
import type { JobApplicationResponseDto } from '../dtos/job-application-response.dto';
import { mapJobApplicationToResponse } from '../mappers/job-application-response.mapper';
import { JobApplicationNoteService } from './job-application-note.service';

/**
 * Builds `JobApplicationResponseDto`s. The old `notes` field carries the
 * latest dated note (T4), so clients that still read it see current text.
 */
@Injectable()
export class JobApplicationResponseService {
  constructor(private readonly noteService: JobApplicationNoteService) {}

  async toResponse(job: JobApplication): Promise<JobApplicationResponseDto> {
    const [response] = await this.toResponses([job]);
    return response;
  }

  async toResponses(
    jobs: JobApplication[],
  ): Promise<JobApplicationResponseDto[]> {
    const latestBodies = await this.noteService.findLatestBodies(
      jobs.map((job) => job.id).filter(Boolean),
    );
    return jobs.map((job) => ({
      ...mapJobApplicationToResponse(job),
      notes: latestBodies.get(job.id) ?? null,
    }));
  }
}
