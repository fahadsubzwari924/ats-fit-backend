import type { EntityManager, Repository } from 'typeorm';
import { JobApplication } from '../../../database/entities/job-application.entity';
import { NotFoundException } from '../../../shared/exceptions/custom-http-exceptions';
import { ERROR_CODES } from '../../../shared/constants/error-codes';

export const JOB_APPLICATION_NOT_FOUND_MESSAGE = 'Job application not found';

/**
 * The caller's job application, or 404. Another user's id gets the same 404
 * so its existence is not revealed.
 */
export async function findOwnedJobOrThrow(
  repository: Repository<JobApplication>,
  jobApplicationId: string,
  userId: string | undefined,
): Promise<JobApplication> {
  const job = userId
    ? await repository.findOne({
        where: { id: jobApplicationId, user_id: userId },
      })
    : null;
  if (!job) {
    throw new NotFoundException(
      JOB_APPLICATION_NOT_FOUND_MESSAGE,
      ERROR_CODES.NOT_FOUND,
    );
  }
  return job;
}

/** Same as `findOwnedJobOrThrow`, row-locked inside a transaction. */
export async function lockOwnedJobOrThrow(
  manager: EntityManager,
  jobApplicationId: string,
  userId: string | undefined,
): Promise<JobApplication> {
  const job = userId
    ? await manager.getRepository(JobApplication).findOne({
        where: { id: jobApplicationId, user_id: userId },
        lock: { mode: 'pessimistic_write' },
      })
    : null;
  if (!job) {
    throw new NotFoundException(
      JOB_APPLICATION_NOT_FOUND_MESSAGE,
      ERROR_CODES.NOT_FOUND,
    );
  }
  return job;
}
