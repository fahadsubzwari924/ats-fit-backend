import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, MoreThanOrEqual, Repository } from 'typeorm';
import { ExtractedResumeContent } from '../../../database/entities/extracted-resume-content.entity';
import { Resume } from '../../../database/entities/resume.entity';
import { TailoringQuestion } from '../../../database/entities/tailoring-session.entity';
import {
  AnsweredProfileQuestion,
  ExtractQuestionCounts,
  PastResumeFile,
  QuestionCountRow,
} from '../interfaces/past-resume.interface';

/** Columns of an archived extract the list needs (never the extracted text). */
const LIST_COLUMNS: (keyof ExtractedResumeContent)[] = [
  'id',
  'resumeId',
  'originalFileName',
  'fileSize',
  'archivedAt',
  'createdAt',
];

/** Reads a user's archived resumes, their files and their profile questions. */
@Injectable()
export class PastResumeRepository {
  constructor(
    @InjectRepository(ExtractedResumeContent)
    private readonly extractRepo: Repository<ExtractedResumeContent>,
    @InjectRepository(Resume)
    private readonly resumeRepo: Repository<Resume>,
    @InjectRepository(TailoringQuestion)
    private readonly questionRepo: Repository<TailoringQuestion>,
  ) {}

  /** Archived extracts not yet past retention, newest archived first. */
  findArchivedExtracts(
    userId: string,
    archivedSince: Date,
  ): Promise<ExtractedResumeContent[]> {
    return this.extractRepo.find({
      select: LIST_COLUMNS,
      where: {
        userId,
        isActive: false,
        archivedAt: MoreThanOrEqual(archivedSince),
      },
      order: { archivedAt: 'DESC' },
    });
  }

  findArchivedExtractContent(
    userId: string,
    extractId: string,
    archivedSince: Date,
  ): Promise<ExtractedResumeContent | null> {
    return this.extractRepo.findOne({
      select: [...LIST_COLUMNS, 'structuredContent'],
      where: {
        id: extractId,
        userId,
        isActive: false,
        archivedAt: MoreThanOrEqual(archivedSince),
      },
    });
  }

  async findFiles(
    userId: string,
    resumeIds: string[],
  ): Promise<PastResumeFile[]> {
    if (resumeIds.length === 0) return [];
    return this.resumeRepo.find({
      select: ['id', 'fileName', 'fileSize', 'pageCount', 'createdAt'],
      where: { id: In(resumeIds), user: { id: userId } },
    });
  }

  /** Profile question counts for many extracts in one grouped query. */
  async countQuestionsByExtract(
    userId: string,
    extractIds: string[],
  ): Promise<Map<string, ExtractQuestionCounts>> {
    if (extractIds.length === 0) return new Map();
    const rows = await this.questionRepo
      .createQueryBuilder('q')
      .select('q.extracted_resume_content_id', 'extractId')
      .addSelect('COUNT(*) FILTER (WHERE q.is_answered)', 'answered')
      .addSelect('COUNT(*)', 'total')
      .where('q.user_id = :userId', { userId })
      .andWhere('q.source = :source', { source: 'profile' })
      .andWhere('q.extracted_resume_content_id IN (:...extractIds)', {
        extractIds,
      })
      .groupBy('q.extracted_resume_content_id')
      .getRawMany<QuestionCountRow>();
    return new Map(
      rows.map((row) => [
        row.extractId,
        { answered: Number(row.answered), total: Number(row.total) },
      ]),
    );
  }

  async findAnsweredQuestions(
    userId: string,
    extractId: string,
  ): Promise<AnsweredProfileQuestion[]> {
    const questions = await this.questionRepo.find({
      select: ['questionText', 'userResponse'],
      where: {
        userId,
        extractedResumeContentId: extractId,
        source: 'profile',
        isAnswered: true,
      },
      order: { orderIndex: 'ASC' },
    });
    return questions.map((question) => ({
      questionText: question.questionText,
      answer: question.userResponse,
    }));
  }
}
