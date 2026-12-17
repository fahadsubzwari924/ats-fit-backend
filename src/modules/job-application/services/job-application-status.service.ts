import { Injectable } from '@nestjs/common';
import { DataSource } from 'typeorm';
import {
  ApplicationStatus,
  JobApplication,
} from '../../../database/entities/job-application.entity';
import { ConflictException } from '../../../shared/exceptions/custom-http-exceptions';
import { ERROR_CODES } from '../../../shared/constants/error-codes';
import { lockOwnedJobOrThrow } from '../utils/find-owned-job';
import {
  appendUndoableStatusChange,
  buildStatusChangeEntry,
  resolveStatusEffectiveAt,
} from '../utils/status-history-entry.builder';
import { resolveStatusUndo } from '../utils/resolve-status-undo';
import { StatusUndoRefusal } from '../enums/status-undo-refusal.enum';
import {
  NOTHING_TO_UNDO_MESSAGE,
  UNDO_WINDOW_PASSED_MESSAGE,
} from '../constants/application-tracker.constants';
import type { IJobApplicationStatusChange } from '../interfaces/job-application-status-change.interface';

function toDateOrNull(iso: string | null): Date | null {
  return iso ? new Date(iso) : null;
}

/**
 * Status changes with an effective date and a short Undo (T1). Both run on a
 * row lock so a double click or a racing undo can't interleave.
 */
@Injectable()
export class JobApplicationStatusService {
  constructor(private readonly dataSource: DataSource) {}

  async changeStatus(
    jobApplicationId: string,
    userId: string,
    change: IJobApplicationStatusChange,
    now: Date = new Date(),
  ): Promise<JobApplication> {
    return this.dataSource.transaction(async (manager) => {
      const job = await lockOwnedJobOrThrow(manager, jobApplicationId, userId);
      const appliedAt = this.resolveAppliedAt(job, change, now);
      const followUpDate =
        change.follow_up_date === undefined
          ? job.follow_up_date
          : toDateOrNull(change.follow_up_date);
      const history = job.status_history ?? [];
      const statusHistory =
        change.status === job.status
          ? history
          : appendUndoableStatusChange(
              history,
              buildStatusChangeEntry(
                job,
                change.status,
                userId,
                resolveStatusEffectiveAt(change.status, appliedAt, now),
                now,
              ),
            );
      Object.assign(job, {
        status: change.status,
        applied_at: appliedAt,
        follow_up_date: followUpDate,
        status_history: statusHistory,
      });
      return manager.getRepository(JobApplication).save(job);
    });
  }

  /**
   * Removes the caller's latest status change if it is under a minute old.
   * One-shot: earlier entries carry no undo snapshot, so a second undo is
   * refused.
   */
  async undoLastStatusChange(
    jobApplicationId: string,
    userId: string,
    now: Date = new Date(),
  ): Promise<JobApplication> {
    return this.dataSource.transaction(async (manager) => {
      const job = await lockOwnedJobOrThrow(manager, jobApplicationId, userId);
      const decision = resolveStatusUndo(job.status_history, userId, now);
      if (decision.canUndo === false) {
        const isWindowPassed =
          decision.refusal === StatusUndoRefusal.WINDOW_PASSED;
        throw new ConflictException(
          isWindowPassed ? UNDO_WINDOW_PASSED_MESSAGE : NOTHING_TO_UNDO_MESSAGE,
          isWindowPassed
            ? ERROR_CODES.STATUS_UNDO_WINDOW_PASSED
            : ERROR_CODES.STATUS_UNDO_NOTHING_TO_UNDO,
        );
      }
      const { entry, entryIndex } = decision;
      const history = [...(job.status_history ?? [])];
      history.splice(entryIndex, 1);
      Object.assign(job, {
        status: entry.from,
        applied_at: toDateOrNull(entry.undo?.applied_at ?? null),
        follow_up_date: toDateOrNull(entry.undo?.follow_up_date ?? null),
        status_history: history,
      });
      return manager.getRepository(JobApplication).save(job);
    });
  }

  /**
   * The chosen date wins; a move to applied without one keeps a stored date
   * or defaults to now; other moves keep what is stored.
   */
  private resolveAppliedAt(
    job: JobApplication,
    change: IJobApplicationStatusChange,
    now: Date,
  ): Date | null {
    if (change.applied_at) return new Date(change.applied_at);
    const isMovingToApplied =
      change.status === ApplicationStatus.APPLIED &&
      job.status !== ApplicationStatus.APPLIED;
    if (isMovingToApplied && !job.applied_at) return now;
    return job.applied_at ?? null;
  }
}
