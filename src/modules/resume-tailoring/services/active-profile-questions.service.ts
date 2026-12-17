import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import {
  TailoringQuestion,
  TailoringQuestionSource,
} from '../../../database/entities/tailoring-session.entity';
import { ExtractedResumeContent } from '../../../database/entities/extracted-resume-content.entity';
import {
  ActiveProfileQuestions,
  ProfileQuestionCompletion,
} from '../interfaces/active-profile-questions.interface';

const PROFILE_SOURCE: TailoringQuestionSource = 'profile';

/**
 * Single source of truth for "which profile questions count right now":
 * only those of the user's active extracted resume. Archived resumes keep
 * their questions (so a restore brings them back) but never leak into counts.
 */
@Injectable()
export class ActiveProfileQuestionsService {
  constructor(
    @InjectRepository(TailoringQuestion)
    private readonly questionRepository: Repository<TailoringQuestion>,
    @InjectRepository(ExtractedResumeContent)
    private readonly extractedResumeRepository: Repository<ExtractedResumeContent>,
  ) {}

  findActiveExtract(userId: string): Promise<ExtractedResumeContent | null> {
    return this.extractedResumeRepository.findOne({
      where: { userId, isActive: true },
      order: { createdAt: 'DESC' },
    });
  }

  async findForActiveResume(userId: string): Promise<ActiveProfileQuestions> {
    const activeExtract = await this.findActiveExtract(userId);
    if (!activeExtract) return { activeExtract: null, questions: [] };

    const questions = await this.findForExtract(userId, activeExtract.id);
    return { activeExtract, questions };
  }

  findForExtract(
    userId: string,
    extractedResumeContentId: string,
  ): Promise<TailoringQuestion[]> {
    return this.questionRepository.find({
      where: { userId, extractedResumeContentId, source: PROFILE_SOURCE },
      order: { orderIndex: 'ASC' },
    });
  }

  summarizeCompletion(
    questions: TailoringQuestion[],
  ): ProfileQuestionCompletion {
    const questionsTotal = questions.length;
    const questionsAnswered = questions.filter((q) => q.isAnswered).length;
    const questionsSkipped = questions.filter((q) => q.isSkipped).length;
    const profileCompleteness =
      questionsTotal > 0 ? questionsAnswered / questionsTotal : 1.0;
    return {
      questionsTotal,
      questionsAnswered,
      questionsSkipped,
      profileCompleteness,
    };
  }
}
