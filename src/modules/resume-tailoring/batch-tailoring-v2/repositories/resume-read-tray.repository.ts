import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { QueueMessage } from '../../../../database/entities/queue-message.entity';
import { QueueMessageStatus } from '../../../../shared/enums/queue-message.enum';
import { SUPERSEDED_READING_DETAILS } from '../../constants/resume-reading.constants';
import {
  RESUME_READ_JOB_TYPE,
  TAILORING_RUN_TRAY_MAX_ITEMS,
} from '../constants/tailoring-runs.constants';

const ACTIVE_READ_STATUSES = [
  QueueMessageStatus.QUEUED,
  QueueMessageStatus.PROCESSING,
  QueueMessageStatus.RETRYING,
];

/**
 * Resume reads (O3's `queue_messages` rows of `extract_resume_content`) for
 * the jobs tray. A read the user dismissed carries `metadata.dismissedAt`;
 * a read whose file was replaced (superseded) is not shown.
 */
@Injectable()
export class ResumeReadTrayRepository {
  constructor(
    @InjectRepository(QueueMessage)
    private readonly queueMessageRepo: Repository<QueueMessage>,
  ) {}

  /** `created_at` is zone-less, set by the database: compared with LOCALTIMESTAMP. */
  findRecent(
    userId: string,
    sinceMs: number,
    activeOnly: boolean,
  ): Promise<QueueMessage[]> {
    const query = this.queueMessageRepo
      .createQueryBuilder('message')
      .where('message.userId = :userId', { userId })
      .andWhere('message.jobType = :jobType', {
        jobType: RESUME_READ_JOB_TYPE,
      })
      .andWhere(
        'message.createdAt > LOCALTIMESTAMP - make_interval(secs => :windowSeconds)',
        { windowSeconds: Math.floor(sinceMs / 1000) },
      )
      .andWhere("message.metadata->>'dismissedAt' IS NULL")
      .andWhere('message.errorDetails IS DISTINCT FROM :superseded', {
        superseded: SUPERSEDED_READING_DETAILS,
      })
      .orderBy('message.createdAt', 'DESC')
      .take(TAILORING_RUN_TRAY_MAX_ITEMS);
    if (activeOnly) {
      query.andWhere('message.status IN (:...activeStatuses)', {
        activeStatuses: ACTIVE_READ_STATUSES,
      });
    }
    return query.getMany();
  }

  /** Hides one of the user's reads from the tray; false when not theirs. */
  async dismiss(queueMessageId: string, userId: string): Promise<boolean> {
    const outcome = await this.queueMessageRepo
      .createQueryBuilder()
      .update(QueueMessage)
      .set({
        metadata: () =>
          `COALESCE(metadata, '{}'::jsonb) || jsonb_build_object('dismissedAt', CAST(:dismissedAt AS text))`,
      })
      .setParameter('dismissedAt', new Date().toISOString())
      .where('id = :id', { id: queueMessageId })
      .andWhere('user_id = :userId', { userId })
      .andWhere('job_type = :jobType', { jobType: RESUME_READ_JOB_TYPE })
      .execute();
    return (outcome.affected ?? 0) > 0;
  }
}
