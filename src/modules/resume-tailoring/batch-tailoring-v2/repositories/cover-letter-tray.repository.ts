import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { MoreThanOrEqual, Repository } from 'typeorm';
import { ResumeGeneration } from '../../../../database/entities/resume-generations.entity';
import { CoverLetterStatus } from '../../cover-letter/enums/cover-letter-status.enum';
import { writingStaleBefore } from '../../cover-letter/utils/cover-letter-view.mapper';
import { TAILORING_RUN_TRAY_MAX_ITEMS } from '../constants/tailoring-runs.constants';

/** The user's cover letters still being written (L2), for the jobs tray. */
@Injectable()
export class CoverLetterTrayRepository {
  constructor(
    @InjectRepository(ResumeGeneration)
    private readonly generations: Repository<ResumeGeneration>,
  ) {}

  /** A write older than the stale limit has failed and isn't listed. */
  findWriting(userId: string): Promise<ResumeGeneration[]> {
    return this.generations.find({
      where: {
        user_id: userId,
        cover_letter_status: CoverLetterStatus.WRITING,
        cover_letter_started_at: MoreThanOrEqual(
          writingStaleBefore(new Date()),
        ),
      },
      select: [
        'id',
        'job_application_id',
        'job_position',
        'company_name',
        'cover_letter_started_at',
      ],
      order: { cover_letter_started_at: 'DESC' },
      take: TAILORING_RUN_TRAY_MAX_ITEMS,
    });
  }
}
