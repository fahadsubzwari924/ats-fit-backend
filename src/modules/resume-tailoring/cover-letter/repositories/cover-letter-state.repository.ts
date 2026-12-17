import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { IsNull, Repository } from 'typeorm';
import { ResumeGeneration } from '../../../../database/entities/resume-generations.entity';
import type { CoverLetterResult } from '../../interfaces/cover-letter.interface';
import { CoverLetterStatus } from '../enums/cover-letter-status.enum';
import { COVER_LETTER_FIRST_VERSION } from '../constants/cover-letter.constants';
import type {
  CoverLetterEdit,
  CoverLetterState,
  CoverLetterWritingInput,
} from '../interfaces/cover-letter-state.interface';

const STATE_COLUMNS: Array<keyof ResumeGeneration> = [
  'id',
  'cover_letter',
  'cover_letter_edited',
  'cover_letter_status',
  'cover_letter_started_at',
  'cover_letter_generated_at',
  'cover_letter_edited_at',
  'cover_letter_version',
  'cover_letter_downloaded_at',
  'job_position',
  'company_name',
];

/**
 * The letter columns of `resume_generations`. Every write is a conditional
 * UPDATE, so two requests can't both start a write, both save one, or
 * overwrite each other's edits.
 */
@Injectable()
export class CoverLetterStateRepository {
  constructor(
    @InjectRepository(ResumeGeneration)
    private readonly generations: Repository<ResumeGeneration>,
  ) {}

  /** Null when the generation doesn't exist or isn't the user's. */
  async findOwned(
    generationId: string,
    userId: string,
  ): Promise<CoverLetterState | null> {
    const row = await this.generations.findOne({
      where: { id: generationId, user_id: userId },
      select: STATE_COLUMNS,
    });
    return row ? toState(row) : null;
  }

  /** The stored job analysis and resume content a letter is written from. */
  async findWritingInput(
    generationId: string,
    userId: string,
  ): Promise<CoverLetterWritingInput | null> {
    const row = await this.generations.findOne({
      where: { id: generationId, user_id: userId },
      select: [
        'id',
        'job_analysis',
        'candidate_content',
        'company_name',
        'job_position',
        'effective_pdf_s3_key',
      ],
    });
    if (!row?.job_analysis || !row.candidate_content) return null;
    return {
      jobAnalysis: row.job_analysis as Record<string, unknown>,
      candidateContent: row.candidate_content as Record<string, unknown>,
      companyName: row.company_name ?? '',
      jobPosition: row.job_position ?? '',
      ...(row.effective_pdf_s3_key ? { hasUsersResume: true } : {}),
    };
  }

  /**
   * Starts a write: only when there is no letter and no live write (a write
   * started before `staleBefore` counts as dead). True when this caller won.
   */
  async claimWriting(
    generationId: string,
    userId: string,
    startedAt: Date,
    staleBefore: Date,
  ): Promise<boolean> {
    const outcome = await this.generations
      .createQueryBuilder()
      .update(ResumeGeneration)
      .set({
        cover_letter_status: CoverLetterStatus.WRITING,
        cover_letter_started_at: startedAt,
      })
      .where('id = :generationId AND user_id = :userId', {
        generationId,
        userId,
      })
      .andWhere('cover_letter IS NULL')
      .andWhere(
        '(cover_letter_status <> :writing OR cover_letter_started_at IS NULL OR cover_letter_started_at < :staleBefore)',
        { writing: CoverLetterStatus.WRITING, staleBefore },
      )
      .execute();
    return (outcome.affected ?? 0) > 0;
  }

  /** Saves the letter if this write still holds the claim. */
  async completeWriting(
    generationId: string,
    startedAt: Date,
    letter: CoverLetterResult,
  ): Promise<boolean> {
    const outcome = await this.generations.update(
      {
        id: generationId,
        cover_letter: IsNull(),
        cover_letter_status: CoverLetterStatus.WRITING,
        cover_letter_started_at: startedAt,
      },
      {
        cover_letter: letter,
        cover_letter_edited: null,
        cover_letter_status: CoverLetterStatus.READY,
        cover_letter_generated_at: new Date(),
        cover_letter_edited_at: null,
        cover_letter_version: COVER_LETTER_FIRST_VERSION,
      },
    );
    return (outcome.affected ?? 0) > 0;
  }

  /** Marks this write failed, unless another write took over. */
  async failWriting(generationId: string, startedAt: Date): Promise<void> {
    await this.generations.update(
      {
        id: generationId,
        cover_letter_status: CoverLetterStatus.WRITING,
        cover_letter_started_at: startedAt,
      },
      { cover_letter_status: CoverLetterStatus.FAILED },
    );
  }

  /** Saves an edit if the letter is still at the version the client saw. */
  async saveEdit(
    generationId: string,
    userId: string,
    edit: CoverLetterEdit,
    isEdited: boolean,
  ): Promise<boolean> {
    const outcome = await this.generations.update(
      {
        id: generationId,
        user_id: userId,
        cover_letter_status: CoverLetterStatus.READY,
        cover_letter_version: edit.expectedVersion,
      },
      {
        cover_letter_edited: isEdited ? edit.content : null,
        cover_letter_edited_at: isEdited ? new Date() : null,
        cover_letter_version: edit.expectedVersion + 1,
      },
    );
    return (outcome.affected ?? 0) > 0;
  }

  /** Records the first PDF download only. */
  async markDownloaded(generationId: string, userId: string): Promise<void> {
    await this.generations.update(
      {
        id: generationId,
        user_id: userId,
        cover_letter_downloaded_at: IsNull(),
      },
      { cover_letter_downloaded_at: new Date() },
    );
  }
}

function toState(row: ResumeGeneration): CoverLetterState {
  return {
    generationId: row.id,
    written: row.cover_letter ?? null,
    edited: row.cover_letter_edited ?? null,
    status: row.cover_letter_status ?? CoverLetterStatus.NONE,
    startedAt: row.cover_letter_started_at ?? null,
    generatedAt: row.cover_letter_generated_at ?? null,
    editedAt: row.cover_letter_edited_at ?? null,
    version: row.cover_letter_version ?? 0,
    downloadedAt: row.cover_letter_downloaded_at ?? null,
    jobPosition: row.job_position ?? null,
    companyName: row.company_name ?? null,
  };
}
