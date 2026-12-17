import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, Repository } from 'typeorm';
import { JobApplication } from '../../../database/entities/job-application.entity';
import { JobApplicationNote } from '../../../database/entities/job-application-note.entity';
import { NotFoundException } from '../../../shared/exceptions/custom-http-exceptions';
import { ERROR_CODES } from '../../../shared/constants/error-codes';
import { findOwnedJobOrThrow } from '../utils/find-owned-job';
import {
  NOTE_BODY_MAX_LENGTH,
  NOTE_NOT_FOUND_MESSAGE,
} from '../constants/application-tracker.constants';
import type {
  IJobApplicationNoteList,
  IJobApplicationNoteView,
} from '../interfaces/job-application-note.interface';

function toNoteView(note: JobApplicationNote): IJobApplicationNoteView {
  return {
    id: note.id,
    jobApplicationId: note.job_application_id,
    body: note.body,
    createdAt: note.created_at,
    updatedAt: note.updated_at,
  };
}

/** Dated notes on a job (T4). Only the job's owner sees or changes them. */
@Injectable()
export class JobApplicationNoteService {
  constructor(
    @InjectRepository(JobApplicationNote)
    private readonly noteRepository: Repository<JobApplicationNote>,
    @InjectRepository(JobApplication)
    private readonly jobApplicationRepository: Repository<JobApplication>,
  ) {}

  async listNotes(
    jobApplicationId: string,
    userId: string,
  ): Promise<IJobApplicationNoteList> {
    await this.assertOwnedJob(jobApplicationId, userId);
    const notes = await this.noteRepository.find({
      where: { job_application_id: jobApplicationId, user_id: userId },
      order: { created_at: 'DESC', id: 'DESC' },
    });
    return { items: notes.map(toNoteView), total: notes.length };
  }

  async addNote(
    jobApplicationId: string,
    userId: string,
    body: string,
  ): Promise<IJobApplicationNoteView> {
    await this.assertOwnedJob(jobApplicationId, userId);
    return toNoteView(await this.insertNote(jobApplicationId, userId, body));
  }

  async updateNote(
    jobApplicationId: string,
    noteId: string,
    userId: string,
    body: string,
  ): Promise<IJobApplicationNoteView> {
    const note = await this.findOwnedNote(jobApplicationId, noteId, userId);
    note.body = body;
    return toNoteView(await this.noteRepository.save(note));
  }

  async deleteNote(
    jobApplicationId: string,
    noteId: string,
    userId: string,
  ): Promise<void> {
    const note = await this.findOwnedNote(jobApplicationId, noteId, userId);
    await this.noteRepository.delete({ id: note.id });
  }

  /**
   * The old `notes` field on `POST`/`PUT /job-applications`: text that
   * differs from the latest note is added as a new note, so a form that
   * re-sends unchanged text adds nothing and nothing is overwritten. Blank
   * text is ignored (it never deletes notes). Caller owns the job.
   */
  async recordLegacyNotesField(
    jobApplicationId: string,
    userId: string,
    text: string | undefined,
  ): Promise<void> {
    const body = text?.trim().slice(0, NOTE_BODY_MAX_LENGTH);
    if (!body) return;
    const latest = await this.findLatestBodies([jobApplicationId]);
    if (latest.get(jobApplicationId) === body) return;
    await this.insertNote(jobApplicationId, userId, body);
  }

  /** Latest note body per job, in one query. */
  async findLatestBodies(
    jobApplicationIds: string[],
  ): Promise<Map<string, string>> {
    if (!jobApplicationIds.length) return new Map();
    const latest = await this.noteRepository
      .createQueryBuilder('n')
      .distinctOn(['n.job_application_id'])
      .select(['n.job_application_id', 'n.body'])
      .where({ job_application_id: In(jobApplicationIds) })
      .orderBy('n.job_application_id')
      .addOrderBy('n.created_at', 'DESC')
      .addOrderBy('n.id', 'DESC')
      .getMany();
    return new Map(latest.map((note) => [note.job_application_id, note.body]));
  }

  private insertNote(
    jobApplicationId: string,
    userId: string,
    body: string,
  ): Promise<JobApplicationNote> {
    return this.noteRepository.save(
      this.noteRepository.create({
        job_application_id: jobApplicationId,
        user_id: userId,
        body,
      }),
    );
  }

  private async assertOwnedJob(
    jobApplicationId: string,
    userId: string,
  ): Promise<void> {
    await findOwnedJobOrThrow(
      this.jobApplicationRepository,
      jobApplicationId,
      userId,
    );
  }

  private async findOwnedNote(
    jobApplicationId: string,
    noteId: string,
    userId: string,
  ): Promise<JobApplicationNote> {
    await this.assertOwnedJob(jobApplicationId, userId);
    const note = await this.noteRepository.findOne({
      where: {
        id: noteId,
        job_application_id: jobApplicationId,
        user_id: userId,
      },
    });
    if (!note) {
      throw new NotFoundException(
        NOTE_NOT_FOUND_MESSAGE,
        ERROR_CODES.NOT_FOUND,
      );
    }
    return note;
  }
}
