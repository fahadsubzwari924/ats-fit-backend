import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { MoreThanOrEqual, Repository } from 'typeorm';
import { ExtractedResumeContent } from '../../../database/entities/extracted-resume-content.entity';
import { Resume } from '../../../database/entities/resume.entity';
import { StoredResumeFileRef } from '../interfaces/resume-download.interface';

const FILE_COLUMNS: (keyof Resume)[] = ['id', 'fileName', 's3Url'];

/** Finds the stored files of a user's resumes (always scoped to the user). */
@Injectable()
export class ResumeFileRepository {
  constructor(
    @InjectRepository(ExtractedResumeContent)
    private readonly extractRepo: Repository<ExtractedResumeContent>,
    @InjectRepository(Resume)
    private readonly resumeRepo: Repository<Resume>,
  ) {}

  /** Newest active file (filtered on the FK column: no join with users). */
  findActiveFile(userId: string): Promise<StoredResumeFileRef | null> {
    return this.resumeRepo
      .createQueryBuilder('resume')
      .select(FILE_COLUMNS.map((column) => `resume.${column}`))
      .where('resume.user_id = :userId', { userId })
      .andWhere('resume.isActive = :isActive', { isActive: true })
      .orderBy('resume.createdAt', 'DESC')
      .getOne();
  }

  /** Whether the user has an active (current) resume file. */
  hasActiveFile(userId: string): Promise<boolean> {
    return this.resumeRepo
      .createQueryBuilder('resume')
      .where('resume.user_id = :userId', { userId })
      .andWhere('resume.isActive = :isActive', { isActive: true })
      .getExists();
  }

  /** An archived extract of the user not yet past retention (id and file link only). */
  findArchivedExtract(
    userId: string,
    extractId: string,
    archivedSince: Date,
  ): Promise<Pick<ExtractedResumeContent, 'id' | 'resumeId'> | null> {
    return this.extractRepo.findOne({
      select: ['id', 'resumeId'],
      where: {
        id: extractId,
        userId,
        isActive: false,
        archivedAt: MoreThanOrEqual(archivedSince),
      },
    });
  }

  findFile(
    userId: string,
    resumeId: string,
  ): Promise<StoredResumeFileRef | null> {
    return this.resumeRepo.findOne({
      select: FILE_COLUMNS,
      where: { id: resumeId, user: { id: userId } },
    });
  }
}
