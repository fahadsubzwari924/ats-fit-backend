import { Injectable } from '@nestjs/common';
import { ExtractedResumeContent } from '../../../database/entities/extracted-resume-content.entity';
import { RESUME_REPLACEMENT } from '../../../shared/constants/resume-replacement.constants';
import { ERROR_CODES } from '../../../shared/constants/error-codes';
import { NotFoundException } from '../../../shared/exceptions/custom-http-exceptions';
import { PastResumeRepository } from '../repositories/past-resume.repository';
import {
  ExtractQuestionCounts,
  PastResume,
  PastResumeDetail,
  PastResumeFile,
  PastResumeList,
} from '../interfaces/past-resume.interface';

const DAY_MS = 24 * 60 * 60 * 1000;
const NO_QUESTIONS: ExtractQuestionCounts = { answered: 0, total: 0 };

const addDays = (date: Date, days: number): Date =>
  new Date(date.getTime() + days * DAY_MS);

/**
 * The "Past resumes" tab: archived resumes of the signed-in user, with
 * restore and deletion dates, and the old paper for the preview.
 * Archives past retention that the daily purge has not removed yet are
 * left out, so `deletesAt` is never in the past.
 */
@Injectable()
export class PastResumesService {
  constructor(private readonly repository: PastResumeRepository) {}

  async listPastResumes(
    userId: string,
    now: Date = new Date(),
  ): Promise<PastResumeList> {
    const extracts = await this.repository.findArchivedExtracts(
      userId,
      this.retentionCutoff(now),
    );
    const linkedFileIds = extracts
      .map((extract) => extract.resumeId)
      .filter((id): id is string => !!id);
    const [files, questionCounts] = await Promise.all([
      this.repository.findFiles(userId, linkedFileIds),
      this.repository.countQuestionsByExtract(
        userId,
        extracts.map((extract) => extract.id),
      ),
    ]);
    const filesById = new Map(files.map((file) => [file.id, file]));

    return {
      items: extracts.map((extract) =>
        this.toPastResume(
          extract,
          extract.resumeId ? filesById.get(extract.resumeId) : undefined,
          questionCounts.get(extract.id) ?? NO_QUESTIONS,
          now,
        ),
      ),
    };
  }

  async getPastResume(
    userId: string,
    extractId: string,
    now: Date = new Date(),
  ): Promise<PastResumeDetail> {
    const extract = await this.repository.findArchivedExtractContent(
      userId,
      extractId,
      this.retentionCutoff(now),
    );
    if (!extract?.archivedAt) {
      throw new NotFoundException(
        'Past resume not found',
        ERROR_CODES.PAST_RESUME_NOT_FOUND,
      );
    }
    const answeredQuestions = await this.repository.findAnsweredQuestions(
      userId,
      extract.id,
    );
    return {
      extractId: extract.id,
      fileName: extract.originalFileName,
      archivedAt: extract.archivedAt,
      structuredContent: extract.structuredContent,
      answeredQuestions,
    };
  }

  private toPastResume(
    extract: ExtractedResumeContent,
    file: PastResumeFile | undefined,
    questions: ExtractQuestionCounts,
    now: Date,
  ): PastResume {
    const archivedAt = extract.archivedAt;
    const restorableUntil = addDays(
      archivedAt,
      RESUME_REPLACEMENT.RESTORE_WINDOW_DAYS,
    );
    return {
      extractId: extract.id,
      fileName: file?.fileName ?? extract.originalFileName,
      uploadedAt: file?.createdAt ?? extract.createdAt,
      archivedAt,
      restorableUntil,
      canRestore: now < restorableUntil,
      deletesAt: addDays(archivedAt, RESUME_REPLACEMENT.ARCHIVE_RETENTION_DAYS),
      fileSize:
        file?.fileSize ?? (extract.fileSize > 0 ? extract.fileSize : null),
      canDownload: !!file,
      pageCount: file?.pageCount ?? null,
      questionsAnswered: questions.answered,
      questionsTotal: questions.total,
    };
  }

  private retentionCutoff(now: Date): Date {
    return addDays(now, -RESUME_REPLACEMENT.ARCHIVE_RETENTION_DAYS);
  }
}
