import { Injectable } from '@nestjs/common';
import type { JobApplication } from '../../../database/entities/job-application.entity';
import type { JobApplicationResponseDto } from '../dtos/job-application-response.dto';
import { mapJobApplicationToResponse } from '../mappers/job-application-response.mapper';

/** Builds `JobApplicationResponseDto`s for the tracker endpoints. */
@Injectable()
export class JobApplicationResponseService {
  toResponse(job: JobApplication): Promise<JobApplicationResponseDto> {
    return Promise.resolve(mapJobApplicationToResponse(job));
  }
}
