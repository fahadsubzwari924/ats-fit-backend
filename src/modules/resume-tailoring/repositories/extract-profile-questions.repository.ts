import { Injectable } from '@nestjs/common';
import { DataSource, EntityManager } from 'typeorm';
import { ExtractedResumeContent } from '../../../database/entities/extracted-resume-content.entity';
import {
  TailoringQuestion,
  TailoringQuestionSource,
} from '../../../database/entities/tailoring-session.entity';
import { ProfileQuestionsStatus } from '../enums/profile-questions-status.enum';
import {
  ProfileQuestionGenerationOutcome,
  ResolvedProfileQuestion,
} from '../interfaces/profile-question.interface';

const PROFILE_SOURCE: TailoringQuestionSource = 'profile';

/**
 * Writes the outcome of question generation onto one extract, only while it
 * is the user's active one (R3): the extract row is locked, so a replace or
 * an onboarding file change waits and a stale job never writes questions
 * onto an archived or deleted read. Questions are written once per extract,
 * so a retried job or two regenerations at once never duplicate them.
 */
@Injectable()
export class ExtractProfileQuestionsRepository {
  constructor(private readonly dataSource: DataSource) {}

  saveOutcome(
    userId: string,
    extractId: string,
    status: ProfileQuestionsStatus,
    questions: ResolvedProfileQuestion[],
  ): Promise<ProfileQuestionGenerationOutcome> {
    return this.dataSource.transaction(async (manager) => {
      const extract = await manager.findOne(ExtractedResumeContent, {
        select: ['id'],
        where: { id: extractId, userId, isActive: true },
        lock: { mode: 'pessimistic_write' },
      });
      if (!extract) {
        return { status, questionsTotal: 0, isSuperseded: true };
      }

      const existing = await this.countQuestions(manager, userId, extractId);
      const questionsTotal =
        existing > 0
          ? existing
          : await this.insertQuestions(manager, userId, extractId, questions);
      const finalStatus =
        questionsTotal > 0 ? ProfileQuestionsStatus.OK : status;
      await manager.update(
        ExtractedResumeContent,
        { id: extractId, userId },
        { questionsStatus: finalStatus },
      );
      return { status: finalStatus, questionsTotal, isSuperseded: false };
    });
  }

  private countQuestions(
    manager: EntityManager,
    userId: string,
    extractId: string,
  ): Promise<number> {
    return manager.count(TailoringQuestion, {
      where: {
        userId,
        extractedResumeContentId: extractId,
        source: PROFILE_SOURCE,
      },
    });
  }

  private async insertQuestions(
    manager: EntityManager,
    userId: string,
    extractId: string,
    questions: ResolvedProfileQuestion[],
  ): Promise<number> {
    if (questions.length === 0) return 0;
    const rows = questions.map((question, orderIndex) =>
      manager.create(TailoringQuestion, {
        userId,
        extractedResumeContentId: extractId,
        source: PROFILE_SOURCE,
        workExperienceIndex: question.workExperienceIndex,
        bulletPointIndex: question.bulletPointIndex,
        originalBulletPoint: question.originalBulletPoint,
        questionText: question.questionText,
        questionCategory: question.questionCategory,
        exampleAnswer: question.exampleAnswer,
        orderIndex,
        isAnswered: false,
        isSkipped: false,
      }),
    );
    await manager.save(TailoringQuestion, rows);
    return rows.length;
  }
}
